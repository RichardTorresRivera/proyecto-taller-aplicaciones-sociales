import { Pool } from "pg";
import { randomUUID } from "node:crypto";
import { mkdtemp, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { aplicarMigraciones } from "../../../scripts/migrar";
import { crearAdministracionInicial } from "../../../scripts/crear-administracion-inicial";
import { reemitirAdministracion } from "../../../scripts/reemitir-administracion";
import { hashToken } from "../../../src/modulos/seguridad/dominio/tokens";

test("RF-105 RNF-101: preparación Azure con distintos otorgantes no hereda identidad real por retención", async () => {
  const sufijo = randomUUID().replaceAll("-", "");
  const operador = `operador_${sufijo}`;
  const migrador = `migrador_${sufijo}`;
  const api = `api_${sufijo}`;
  const retencion = `retencion_${sufijo}`;
  const tabla = `identidad_${sufijo}`;
  const pool = new Pool({ connectionString: process.env.BD_PRUEBAS_URL, max: 1 });
  const cliente = await pool.connect();
  try {
    await cliente.query("BEGIN");
    const base = (await cliente.query<{ nombre: string }>("SELECT current_database() AS nombre")).rows[0].nombre;
    if (!/^[a-z0-9_]+$/.test(base)) throw new Error("Nombre de base de pruebas inválido");
    await cliente.query(`CREATE ROLE ${operador} CREATEROLE CREATEDB; ALTER DATABASE ${base} OWNER TO ${operador}; SET LOCAL ROLE ${operador}`);
    const fuente = await readFile(join(__dirname, "../../../../infra/scripts/preparar-roles.mjs"), "utf8");
    const original = fuente.match(/cliente\.query\(`([\s\S]*?)`\)/)?.[1];
    if (!original) throw new Error("No se encontró la preparación SQL real de Azure");
    const sql = original.replaceAll("sigecat_migrador", migrador).replaceAll("sigecat_api", api)
      .replaceAll("sigecat_retencion", retencion).replaceAll("administracion", operador)
      .replaceAll("DATABASE sigecat", `DATABASE ${base}`);
    await cliente.query(sql);
    await cliente.query(`SET LOCAL ROLE ${migrador}; CREATE TABLE ${tabla}(id integer); GRANT SELECT ON ${tabla} TO ${retencion}`);
    await cliente.query(`GRANT ${retencion} TO ${api}; GRANT ${retencion} TO ${api} WITH SET TRUE; GRANT ${retencion} TO ${api} WITH INHERIT FALSE`);
    const resultado = await cliente.query<{ heredada: boolean }>("SELECT has_table_privilege($1,$2,'SELECT') AS heredada", [api, tabla]);
    expect(resultado.rows[0].heredada).toBe(false);
    const membresias = await cliente.query<{ hereda: boolean; permiteRol: boolean }>(
      "SELECT inherit_option AS hereda,set_option AS \"permiteRol\" FROM pg_auth_members WHERE roleid=$1::regrole AND member=$2::regrole", [retencion, api],
    );
    expect(membresias.rows).toHaveLength(2);
    expect(membresias.rows.every(fila => !fila.hereda && fila.permiteRol)).toBe(true);
  } finally {
    await cliente.query("ROLLBACK"); cliente.release(); await pool.end();
  }
});

test("infra: runner detecta checksum alterado, acepta migración menor tardía y deshace SQL fallido", async () => {
  const esquema = `runner_${randomUUID().replaceAll("-", "")}`;
  const carpeta = await mkdtemp(join(tmpdir(), "sigecat-migraciones-"));
  const pool = new Pool({ connectionString: process.env.BD_PRUEBAS_URL, max: 1 });
  const cliente = await pool.connect();
  try {
    await cliente.query(`CREATE SCHEMA ${esquema}; SET search_path TO ${esquema},pg_catalog`);
    await writeFile(join(carpeta, "0002_prueba.sql"), "CREATE TABLE prueba(id integer PRIMARY KEY);");
    await aplicarMigraciones(cliente, carpeta);
    await writeFile(join(carpeta, "0001_tardia.sql"), "CREATE TABLE tardia(id integer);");
    await aplicarMigraciones(cliente, carpeta);
    expect((await cliente.query("SELECT version FROM esquema_migracion ORDER BY version")).rows).toEqual([{ version: 1 }, { version: 2 }]);
    await writeFile(join(carpeta, "0002_prueba.sql"), "CREATE TABLE cambiado(id integer);");
    await expect(aplicarMigraciones(cliente, carpeta)).rejects.toThrow("Migracion aplicada modificada");
    await writeFile(join(carpeta, "0002_prueba.sql"), "CREATE TABLE prueba(id integer PRIMARY KEY);");
    await writeFile(join(carpeta, "0003_fallida.sql"), "CREATE TABLE no_debe_quedar(id integer); SELECT funcion_inexistente();");
    await expect(aplicarMigraciones(cliente, carpeta)).rejects.toMatchObject({ code: "42883" });
    expect((await cliente.query("SELECT to_regclass('no_debe_quedar') AS tabla")).rows[0].tabla).toBeNull();
  } finally {
    await cliente.query(`RESET search_path; DROP SCHEMA ${esquema} CASCADE`); cliente.release(); await pool.end(); await rm(carpeta, { recursive: true });
  }
});
test("RF-111 RF-102: administración inicial se crea una vez y no reemite el enlace", async () => {
  const pool = new Pool({ connectionString: process.env.BD_PRUEBAS_URL, max: 1 });
  const cliente = await pool.connect();
  const anterior = process.env.URL_WEB;
  process.env.URL_WEB = "https://sigecat.example";
  try {
    await cliente.query("BEGIN");
    const primera = await crearAdministracionInicial(cliente, "Administración de arranque");
    expect(primera?.url).toMatch(/^https:\/\/sigecat\.example\/acceso\/equipo#t=[A-Za-z0-9_-]{43}$/);
    expect(await crearAdministracionInicial(cliente, "Otro intento")).toBeNull();
    expect((await cliente.query("SELECT count(*)::integer AS cantidad FROM credencial WHERE cuenta_id=$1", [primera!.cuentaId])).rows[0].cantidad).toBe(1);
  } finally { await cliente.query("ROLLBACK"); cliente.release(); await pool.end(); if (anterior === undefined) delete process.env.URL_WEB; else process.env.URL_WEB = anterior; }
});

test("RF-111: recuperar administración reemite el enlace y termina su credencial anterior", async () => {
  const pool = new Pool({ connectionString: process.env.BD_PRUEBAS_URL, max: 1 });
  const cliente = await pool.connect();
  const anterior = process.env.URL_WEB;
  process.env.URL_WEB = "https://sigecat.example";
  try {
    await cliente.query("BEGIN");
    const primera = (await crearAdministracionInicial(cliente, "Administración recuperable"))!;
    const recuperada = await reemitirAdministracion(cliente);
    expect(recuperada.cuentaId).toBe(primera.cuentaId);
    expect(recuperada.url).not.toBe(primera.url);
    const token = new URLSearchParams(new URL(recuperada.url).hash.slice(1)).get("t")!;
    const credenciales = (await cliente.query("SELECT token_hash,estado,motivo_fin FROM credencial WHERE cuenta_id=$1", [primera.cuentaId])).rows;
    expect(credenciales).toHaveLength(2);
    expect(credenciales.find(c => c.estado === "terminada").motivo_fin).toBe("reemision");
    expect(credenciales.find(c => c.estado === "emitida").token_hash).toEqual(hashToken(token));
    expect(await crearAdministracionInicial(cliente, "Otro intento")).toBeNull();
  } finally { await cliente.query("ROLLBACK"); cliente.release(); await pool.end(); if (anterior === undefined) delete process.env.URL_WEB; else process.env.URL_WEB = anterior; }
});

test("RF-102 RF-111: recuperación exige administración activa y selección explícita si hay varias", async () => {
  const pool = new Pool({ connectionString: process.env.BD_PRUEBAS_URL, max: 1 });
  const cliente = await pool.connect();
  const anterior = process.env.URL_WEB;
  process.env.URL_WEB = "https://sigecat.example";
  try {
    await cliente.query("BEGIN");
    await expect(reemitirAdministracion(cliente)).rejects.toThrow("No hay administración activa");
    const primera = (await crearAdministracionInicial(cliente, "Administración principal"))!;
    const segundaId = randomUUID();
    const otraId = randomUUID();
    await cliente.query("INSERT INTO cuenta(id,identidad_operativa,es_menor) VALUES($1,'Administración secundaria',false),($2,'Cuenta sin administración',false)", [segundaId, otraId]);
    await cliente.query("INSERT INTO rol_cuenta(cuenta_id,rol) VALUES($1,'administracion')", [segundaId]);
    await expect(reemitirAdministracion(cliente)).rejects.toThrow("Hay varias administraciones activas");
    await expect(reemitirAdministracion(cliente, otraId)).rejects.toThrow("no es una administración activa");
    await expect(reemitirAdministracion(cliente, "invalido")).rejects.toThrow("UUID válido");
    expect((await cliente.query("SELECT count(*)::integer AS cantidad FROM credencial")).rows[0].cantidad).toBe(1);
    expect((await reemitirAdministracion(cliente, segundaId)).cuentaId).toBe(segundaId);
    expect((await cliente.query("SELECT estado FROM credencial WHERE cuenta_id=$1", [primera.cuentaId])).rows).toEqual([{ estado: "emitida" }]);
    await cliente.query("UPDATE cuenta SET activa=false WHERE id=$1", [segundaId]);
    await expect(reemitirAdministracion(cliente, segundaId)).rejects.toThrow("no es una administración activa");
  } finally { await cliente.query("ROLLBACK"); cliente.release(); await pool.end(); if (anterior === undefined) delete process.env.URL_WEB; else process.env.URL_WEB = anterior; }
});
