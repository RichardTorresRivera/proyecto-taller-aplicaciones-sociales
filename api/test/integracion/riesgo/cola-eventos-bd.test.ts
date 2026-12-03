import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { idSesion } from "@/lib/asistencia/sesiones";
import { enTransaccion } from "../../../src/compartido/bd/transaccion";
import { publicarEventosAsistencia, type ColaEventos } from "../../../src/modulos/asistencia/aplicacion/publicar-eventos";
import { crearMensajeEvento, leerMensajeEvento, type MensajeEventoAsistencia } from "../../../src/modulos/asistencia/dominio/mensaje-evento";
import { recalcularRiesgoPorEvento } from "../../../src/modulos/riesgo/aplicacion/recalcular-riesgo";
import { procesarEventoCola } from "../../../src/modulos/riesgo/aplicacion/procesar-evento-cola";
import { participanteRetencionRiesgo } from "../../../src/modulos/riesgo/aplicacion/retencion";

const esquema = `riesgo_cola_${randomUUID().replaceAll("-", "")}`;
let pool: Pool;
jest.mock("../../../src/compartido/bd/pool", () => ({ obtenerPool: () => pool, consultar: (texto: string, valores: unknown[]) => pool.query(texto, valores) }));

const cicloId = randomUUID(), grupoId = randomUUID(), cuentaId = randomUUID();
const domingos = ["2020-10-04", "2020-10-11", "2020-10-18"];
const ahora = new Date("2020-11-02T17:00:00Z");

class ColaDoble implements ColaEventos {
  recibidos: string[] = [];
  constructor(private readonly fallarEn?: number, private readonly demoraMs = 0) {}
  async enviar(texto: string): Promise<void> {
    if (this.demoraMs) await new Promise(listo => setTimeout(listo, this.demoraMs));
    if (this.fallarEn !== undefined && this.recibidos.length === this.fallarEn) throw new Error("cola no disponible");
    this.recibidos.push(texto);
  }
  mensajes(): MensajeEventoAsistencia[] { return this.recibidos.map(texto => leerMensajeEvento(Buffer.from(texto, "base64").toString("utf8"))!); }
}

async function crearNino(): Promise<string> {
  const id = randomUUID(), apoderado = randomUUID(), consentimiento = randomUUID(), inscripcion = randomUUID();
  await pool.query("INSERT INTO catequizando(id,nombres,apellidos,fecha_nacimiento,sexo,bautizado,creado_por) VALUES($1,'Ana','Prueba','2010-01-01','femenino',true,$2)", [id, cuentaId]);
  await pool.query("INSERT INTO apoderado(id,nombres,apellidos,tipo_contacto,valor_contacto) VALUES($1,'Adulto','Prueba','otro','prueba')", [apoderado]);
  await pool.query("INSERT INTO consentimiento(id,catequizando_id,apoderado_id,texto_id,canal,registrado_por) VALUES($1,$2,$3,'00100000-0000-4000-8000-000000000001','presencial',$4)", [consentimiento, id, apoderado, cuentaId]);
  await pool.query("INSERT INTO inscripcion(id,catequizando_id,ciclo_id,consentimiento_id,edad_al_inicio,edad_fuera_rango_confirmada,huella_peticion,desde) VALUES($1,$2,$3,$4,10,false,'prueba','2020-01-01T05:00:00Z')", [inscripcion, id, cicloId, consentimiento]);
  await pool.query("INSERT INTO asignacion_grupo(id,inscripcion_id,grupo_id,asignado_por,fuera_de_sugerencia,desde) VALUES($1,$2,$3,$4,false,'2020-01-01T05:00:00Z')", [randomUUID(), inscripcion, grupoId, cuentaId]);
  return id;
}

/** Marca el domingo completo (misa y catequesis) con el mismo valor. */
async function asistir(nino: string, fecha: string, valor: "presente" | "ausente"): Promise<void> {
  for (const tipo of ["misa", "catequesis"] as const) {
    await pool.query(`INSERT INTO asistencia(id,ciclo_id,sesion_id,catequizando_id,valor,tipo_registro,hora_primer_registro,recibido_primer_registro,corregida,conflicto)
      VALUES($1,$2,$3,$4,$5,'manual',$6,$6,false,false) ON CONFLICT(sesion_id,catequizando_id) DO UPDATE SET valor=EXCLUDED.valor,corregida=true`,
    [randomUUID(), cicloId, idSesion(cicloId, fecha, tipo), nino, valor, `${fecha}T13:00:00Z`]);
  }
}

async function evento(nino: string | null, fecha = domingos[0]): Promise<number> {
  const fila = await pool.query<{ secuencia: string }>("INSERT INTO evento_asistencia(tipo,ciclo_id,catequizando_id,fecha) VALUES('valor_cambiado',$1,$2,$3) RETURNING secuencia", [cicloId, nino, fecha]);
  return Number(fila.rows[0].secuencia);
}
const cursor = async (): Promise<number> => Number((await pool.query<{ ultima_secuencia: string }>("SELECT ultima_secuencia FROM cursor_publicacion_evento WHERE destino='eventos-asistencia'")).rows[0]?.ultima_secuencia ?? 0);
const mensajePara = (nino: string, secuencia = 1, ciclo = cicloId) => crearMensajeEvento({ secuencia, tipo: "valor_cambiado", cicloId: ciclo, catequizandoId: nino, fecha: domingos[0], creadoEn: ahora.toISOString() });
const recalcular = (mensaje: MensajeEventoAsistencia) => enTransaccion(tx => recalcularRiesgoPorEvento(mensaje, ahora, tx));
const alertas = async (nino: string) => (await pool.query<{ tipo: string; abierta: boolean; motivo_cierre: string | null; sin_ficha: boolean }>("SELECT tipo,cerrada_en IS NULL AS abierta,motivo_cierre,sin_ficha FROM riesgo_alerta WHERE catequizando_id=$1 ORDER BY abierta_en", [nino])).rows;
const estado = async (nino: string) => (await pool.query<{ paso: string; conteo: number }>("SELECT paso,conteo FROM riesgo_estado WHERE catequizando_id=$1", [nino])).rows[0];

beforeAll(async () => {
  const url = process.env.BD_PRUEBAS_URL;
  if (!url) throw new Error("Falta BD_PRUEBAS_URL: levantar PostgreSQL de api/docker-compose.yml; integración 013 no se omite");
  pool = new Pool({ connectionString: url, max: 3, options: `-c search_path=${esquema},pg_catalog -c timezone=America/Lima -c statement_timeout=15000` });
  const conexion = await pool.connect();
  try {
    await conexion.query(`CREATE SCHEMA ${esquema}; GRANT USAGE ON SCHEMA ${esquema} TO sigecat_api,sigecat_retencion; SET search_path TO ${esquema},pg_catalog`);
    const directorio = resolve(__dirname, "../../../migraciones");
    const archivos = (await readdir(directorio)).filter(archivo => /^(000[2-9]|01\d\d|02\d\d|03\d\d|0505|0701|0801|1301)_.*\.sql$/.test(archivo)).sort();
    if (!archivos.some(archivo => archivo.startsWith("0701_")) || !archivos.some(archivo => archivo.startsWith("1301_"))) throw new Error("Faltan migraciones 0701/1301 de la spec 013");
    for (const archivo of archivos) await conexion.query((await readFile(resolve(directorio, archivo), "utf8")).replace(/\bpublic\b/g, esquema));
  } finally { conexion.release(); }
  await pool.query("INSERT INTO cuenta(id,identidad_operativa,es_menor) VALUES($1,'Coordinación 013',false)", [cuentaId]);
  await pool.query("INSERT INTO ciclo(id,nombre,inicio,fin,estado,abierto_por) VALUES($1,'Ciclo de prueba 013','2020-01-01','2020-12-31','abierto',$2)", [cicloId, cuentaId]);
  await pool.query("INSERT INTO grupo(id,ciclo_id,nombre,edad_minima,edad_maxima,modalidad) VALUES($1,$2,'Grupo 013',8,13,'mixto')", [grupoId, cicloId]);
  for (const fecha of domingos) {
    await pool.query("INSERT INTO sesion(id,ciclo_id,fecha,tipo) VALUES($1,$3,$4,'misa'),($2,$3,$4,'catequesis')", [idSesion(cicloId, fecha, "misa"), idSesion(cicloId, fecha, "catequesis"), cicloId, fecha]);
  }
}, 60000);
afterAll(async () => { if (pool) { try { await pool.query(`DROP SCHEMA IF EXISTS ${esquema} CASCADE`); } finally { await pool.end(); } } });

describe("relevo evento_asistencia → cola", () => {
  test("RF-1301 RF-1303: publica en orden de secuencia solo identificadores y fechas, salta lo anonimizado y avanza el cursor", async () => {
    const nino = await crearNino();
    const inicial = await cursor();
    const primera = await evento(nino), anonimizado = await evento(null), tercera = await evento(nino, domingos[1]);
    const cola = new ColaDoble();
    const resultado = await publicarEventosAsistencia(cola);
    expect(resultado).toEqual({ omitida: false, publicados: 2, saltados: 1, desde: inicial, hasta: tercera });
    expect(cola.mensajes().map(m => m.secuencia)).toEqual([primera, tercera]);
    expect(cola.mensajes()[0]).toEqual({ version: 1, secuencia: primera, tipo: "valor_cambiado", cicloId, catequizandoId: nino, fecha: domingos[0], creadoEn: expect.any(String) });
    expect(JSON.stringify(cola.mensajes())).not.toContain("Ana");
    expect(anonimizado).toBe(primera + 1);
    expect(await cursor()).toBe(tercera);
    const otra = new ColaDoble();
    expect(await publicarEventosAsistencia(otra)).toMatchObject({ publicados: 0, saltados: 0 });
    expect(otra.recibidos).toEqual([]);
  });

  test("RF-1302: si un envío falla el cursor queda en el último aceptado y la siguiente ejecución sigue desde ahí", async () => {
    const nino = await crearNino();
    const inicial = await cursor();
    const secuencias = [await evento(nino), await evento(nino), await evento(nino)];
    const rota = new ColaDoble(1);
    await expect(publicarEventosAsistencia(rota)).rejects.toThrow(`publicacion_eventos_interrumpida:${secuencias[0]}`);
    expect(rota.mensajes().map(m => m.secuencia)).toEqual([secuencias[0]]);
    expect(await cursor()).toBe(secuencias[0]);
    expect(inicial).toBeLessThan(secuencias[0]);
    const sana = new ColaDoble();
    await publicarEventosAsistencia(sana);
    expect(sana.mensajes().map(m => m.secuencia)).toEqual(secuencias.slice(1));
    expect(await cursor()).toBe(secuencias[2]);
  });

  test("RF-1302: dos ejecuciones simultáneas no publican el mismo evento dos veces", async () => {
    const nino = await crearNino();
    for (let i = 0; i < 5; i++) await evento(nino);
    const a = new ColaDoble(undefined, 20), b = new ColaDoble(undefined, 20);
    const resultados = await Promise.all([publicarEventosAsistencia(a), publicarEventosAsistencia(b)]);
    expect(resultados.filter(r => r.omitida)).toHaveLength(1);
    expect(a.recibidos.length + b.recibidos.length).toBe(5);
  });

  test("RF-1301: publica en lotes de 100 hasta vaciar la bandeja en una ejecución", async () => {
    const nino = await crearNino();
    await pool.query("INSERT INTO evento_asistencia(tipo,ciclo_id,catequizando_id,fecha) SELECT 'valor_cambiado',$1,$2,$3 FROM generate_series(1,250)", [cicloId, nino, domingos[0]]);
    const cola = new ColaDoble();
    expect(await publicarEventosAsistencia(cola)).toMatchObject({ publicados: 250 });
    const secuencias = cola.mensajes().map(m => m.secuencia);
    expect(secuencias).toEqual([...secuencias].sort((x, y) => x - y));
  });
});

describe("consumidor de la cola → alertas de riesgo", () => {
  test("RF-1304 RF-1305: dos domingos de falta abren la alerta de contacto y guardan el estado", async () => {
    const nino = await crearNino();
    await asistir(nino, domingos[0], "ausente");
    await asistir(nino, domingos[1], "ausente");
    await asistir(nino, domingos[2], "presente");
    expect(await recalcular(mensajePara(nino))).toEqual({ estado: "recalculado", paso: "contacto", abierta: "contacto", cerrada: null });
    expect(await estado(nino)).toEqual({ paso: "contacto", conteo: 2 });
    expect(await alertas(nino)).toEqual([{ tipo: "contacto", abierta: true, motivo_cierre: null, sin_ficha: true }]);
  });

  test("RF-1306: reprocesar el mismo mensaje o uno anterior no duplica alertas", async () => {
    const nino = await crearNino();
    await asistir(nino, domingos[0], "ausente");
    await asistir(nino, domingos[1], "ausente");
    await recalcular(mensajePara(nino, 9));
    await recalcular(mensajePara(nino, 9));
    await recalcular(mensajePara(nino, 3));
    await Promise.all([recalcular(mensajePara(nino, 9)), recalcular(mensajePara(nino, 10))]);
    expect(await alertas(nino)).toHaveLength(1);
    expect(await estado(nino)).toEqual({ paso: "contacto", conteo: 2 });
  });

  test("RF-1305: subir a citación supera el contacto y una corrección que baja el conteo cierra la alerta", async () => {
    const nino = await crearNino();
    await asistir(nino, domingos[0], "ausente");
    await asistir(nino, domingos[1], "ausente");
    await recalcular(mensajePara(nino));
    await asistir(nino, domingos[2], "ausente");
    expect(await recalcular(mensajePara(nino))).toMatchObject({ paso: "citacion", abierta: "citacion", cerrada: "superada" });
    await asistir(nino, domingos[1], "presente");
    await asistir(nino, domingos[2], "presente");
    expect(await recalcular(mensajePara(nino))).toMatchObject({ paso: "sin_riesgo", abierta: null, cerrada: "ya_no_aplica" });
    expect(await alertas(nino)).toEqual([
      { tipo: "contacto", abierta: false, motivo_cierre: "superada", sin_ficha: true },
      { tipo: "citacion", abierta: false, motivo_cierre: "ya_no_aplica", sin_ficha: true },
    ]);
  });

  test("RF-1307: un ciclo que no es el abierto o un niño no inscrito no se recalculan", async () => {
    const nino = await crearNino();
    await asistir(nino, domingos[0], "ausente");
    await asistir(nino, domingos[1], "ausente");
    expect(await recalcular(mensajePara(nino, 1, randomUUID()))).toEqual({ estado: "ciclo_cerrado" });
    expect(await recalcular(mensajePara(randomUUID()))).toEqual({ estado: "inactivo" });
    expect(await estado(nino)).toBeUndefined();
  });

  test("RF-1304 RNF-1302: el disparador procesa el mensaje del relevo y su log no lleva identificadores", async () => {
    const nino = await crearNino();
    await asistir(nino, domingos[0], "ausente");
    await asistir(nino, domingos[1], "ausente");
    await evento(nino);
    const cola = new ColaDoble();
    await publicarEventosAsistencia(cola);
    const contexto = { log: jest.fn(), warn: jest.fn() };
    const texto = Buffer.from(cola.recibidos.at(-1)!, "base64").toString("utf8");
    expect(await procesarEventoCola(JSON.parse(texto), contexto, () => ahora)).toMatchObject({ estado: "recalculado", paso: "contacto" });
    expect(JSON.stringify(contexto.log.mock.calls)).not.toContain(nino);
    expect(await alertas(nino)).toHaveLength(1);
  });

  test("RF-1308: retirar el consentimiento borra estado y alertas del niño; vencer el ciclo borra las del ciclo", async () => {
    const nino = await crearNino(), otro = await crearNino();
    for (const id of [nino, otro]) { await asistir(id, domingos[0], "ausente"); await asistir(id, domingos[1], "ausente"); await recalcular(mensajePara(id)); }
    expect(participanteRetencionRiesgo.tablas).toEqual(["riesgo_estado", "riesgo_alerta"]);
    expect(await enTransaccion(tx => participanteRetencionRiesgo.alRetirarConsentimiento(nino, tx))).toEqual({ blobs: [], cantidad: 2 });
    expect(await estado(nino)).toBeUndefined();
    expect(await alertas(nino)).toEqual([]);
    expect(await estado(otro)).toBeDefined();
    await enTransaccion(tx => participanteRetencionRiesgo.alVencerCiclo(cicloId, tx));
    expect((await pool.query("SELECT count(*)::int AS n FROM riesgo_estado")).rows[0].n).toBe(0);
    expect((await pool.query("SELECT count(*)::int AS n FROM riesgo_alerta")).rows[0].n).toBe(0);
  });
});
