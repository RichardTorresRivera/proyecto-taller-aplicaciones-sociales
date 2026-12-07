/// <reference types="node" />
// Lee el código fuente: los tipos de Node llegan como transitiva y tsconfig limita `types`, por eso la referencia local.
import fs from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(__dirname, "..");
const APP = path.join(RAIZ, "app");

function archivos(directorio: string): string[] {
  return fs.readdirSync(directorio, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = path.join(directorio, entrada.name);
    if (entrada.isDirectory()) return entrada.name === "__tests__" ? [] : archivos(ruta);
    return /\.(tsx?|jsx?)$/.test(entrada.name) ? [ruta] : [];
  });
}

/** Patrones de ruta de Expo Router: sin grupos `(x)`, sin `index` y con `[x]` como comodín de un segmento. */
function patronesDeRutas(): string[][] {
  return archivos(APP)
    .map((ruta) => path.relative(APP, ruta).split(path.sep).join("/").replace(/\.(tsx?|jsx?)$/, ""))
    .filter((ruta) => !ruta.split("/").pop()!.startsWith("_"))
    .map((ruta) => ruta.split("/").filter((segmento) => !/^\(.*\)$/.test(segmento) && segmento !== "index"));
}

function existe(destino: string, patrones: string[][]): boolean {
  const segmentos = destino.split("?")[0].split("#")[0].split("/").filter(Boolean);
  return patrones.some((patron) => {
    const resto = patron.findIndex((s) => /^\[\.\.\..*\]$/.test(s));
    if (resto >= 0) return segmentos.length >= resto && patron.slice(0, resto).every((s, i) => /^\[.*\]$/.test(s) || s === segmentos[i]);
    return patron.length === segmentos.length && patron.every((s, i) => /^\[.*\]$/.test(s) || s === segmentos[i]);
  });
}

type Destino = { archivo: string; linea: number; ruta: string };

const PROPIEDAD_RUTA = /\bruta:\s*(["'`])(\/[^"'`]*)\1/g;

/**
 * Destinos escritos como literal en `router.push/replace` (cadena, plantilla u objeto con `pathname`)
 * y en propiedades `ruta:` que las pantallas de navegación pasan a `router.push`.
 */
function destinosDeNavegacion(): Destino[] {
  const encontrados: Destino[] = [];
  const llamada = /router\.(?:push|replace)\(\s*(?:\{\s*pathname:\s*)?(["'`])([^"'`]*)\1/g;
  for (const archivo of archivos(RAIZ)) {
    const contenido = fs.readFileSync(archivo, "utf8");
    for (const expresion of [llamada, PROPIEDAD_RUTA]) {
      for (const coincidencia of contenido.matchAll(expresion)) {
        const ruta = coincidencia[2].replace(/\$\{[^}]*\}/g, "x");
        if (!ruta.startsWith("/")) continue;
        const linea = contenido.slice(0, coincidencia.index).split("\n").length;
        encontrados.push({ archivo: path.relative(RAIZ, archivo).split(path.sep).join("/"), linea, ruta });
      }
    }
  }
  return encontrados;
}

test("la comprobación de rutas encuentra las llamadas de navegación del código", () => {
  const destinos = destinosDeNavegacion();
  expect(destinos.length).toBeGreaterThan(30);
  expect(destinos.some((d) => d.ruta === "/cuentas/[id]")).toBe(true);
  expect(destinos.some((d) => d.ruta === "/catequizandos/x/carne")).toBe(true);
});

test("cada router.push/replace apunta a una ruta que tiene archivo en src/app", () => {
  const patrones = patronesDeRutas();
  const rotas = destinosDeNavegacion()
    .filter((destino) => !existe(destino.ruta, patrones))
    .map((destino) => `${destino.archivo}:${destino.linea} → ${destino.ruta}`);

  expect(rotas).toEqual([]);
});

test("el comprobador distingue rutas con archivo de rutas sin archivo", () => {
  const patrones = patronesDeRutas();
  expect(existe("/cuentas", patrones)).toBe(true);
  expect(existe("/cuentas/abc", patrones)).toBe(true);
  expect(existe("/catequizandos/abc/carne", patrones)).toBe(true);
  expect(existe("/familia", patrones)).toBe(true);
  expect(existe("/coordinacion/grupos/nuevo", patrones)).toBe(false);
  expect(existe("/ruta/que/no/existe", patrones)).toBe(false);
});

test("ninguna ruta del menú de navegación lleva un parámetro [id] sin resolver", () => {
  const conCorchetes = destinosDeNavegacion()
    .filter((destino) => destino.archivo === "app/navegacion.tsx" && destino.ruta.includes("["))
    .map((destino) => `${destino.archivo}:${destino.linea} → ${destino.ruta}`);

  expect(conCorchetes).toEqual([]);
});

test("el comprobador de corchetes lee las rutas del menú y detecta un [id]", () => {
  const fuente = fs.readFileSync(path.join(RAIZ, "app", "navegacion.tsx"), "utf8");
  expect(Array.from(fuente.matchAll(PROPIEDAD_RUTA)).length).toBeGreaterThan(10);
  expect(Array.from('{ ruta: "/catequizandos/[id]" }'.matchAll(PROPIEDAD_RUTA))[0][2]).toContain("[");
});
