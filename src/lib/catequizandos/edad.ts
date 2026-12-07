export function esFechaCivil(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}
export function edadEnFecha(nacimiento: string, fecha: string): number {
  if (!esFechaCivil(nacimiento) || !esFechaCivil(fecha) || nacimiento > fecha) throw new Error("fecha_invalida");
  return Number(fecha.slice(0, 4)) - Number(nacimiento.slice(0, 4)) - (fecha.slice(5) < nacimiento.slice(5) ? 1 : 0);
}
export const edadAlInicioDelCiclo = edadEnFecha;
export const estaEnRangoCatequesis = (edad: number): boolean => Number.isInteger(edad) && edad >= 8 && edad <= 13;

/**
 * Edad al inicio del ciclo para mostrarla mientras se escribe la fecha: `null` si la fecha
 * está incompleta, no existe o es posterior al inicio, en vez de lanzar `fecha_invalida`.
 */
export function edadSiEsValida(nacimiento: string, inicioCiclo: string): number | null {
  if (!esFechaCivil(nacimiento) || !esFechaCivil(inicioCiclo)) return null;
  try {
    return edadAlInicioDelCiclo(nacimiento, inicioCiclo);
  } catch {
    return null;
  }
}

/** Deja solo dígitos (máximo 8) y pone los guiones de AAAA-MM-DD: "20170501" → "2017-05-01". */
export function autocompletarFecha(texto: string): string {
  const digitos = texto.replace(/\D/g, "").slice(0, 8);
  if (digitos.length <= 4) return digitos;
  if (digitos.length <= 6) return `${digitos.slice(0, 4)}-${digitos.slice(4)}`;
  return `${digitos.slice(0, 4)}-${digitos.slice(4, 6)}-${digitos.slice(6)}`;
}
