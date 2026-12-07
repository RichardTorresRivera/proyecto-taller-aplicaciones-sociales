import type { Rol } from "./contexto-acceso";
export type Alcance = "ciclo" | "grupos" | "apoderados" | "ninguno";
type Permiso = { escritura: boolean; roles: Partial<Record<Rol, Alcance>>; propia?: boolean };
const coordinacion = { coordinacion: "ciclo" } as const;
const lectura = { coordinacion: "ciclo", catequista: "grupos", familia: "apoderados" } as const;
const consultaOperativa = { ...lectura, supervision: "ciclo" } as const;
export const MATRIZ_PERMISOS = {
  "yo:leer": { escritura: false, roles: { administracion: "ciclo", ...consultaOperativa } },
  "cuentas:gestionar": { escritura: true, roles: { administracion: "ciclo", ...coordinacion } },
  "identidad-real:leer": { escritura: false, roles: { administracion: "ciclo" } },
  "roles:asignar-equipo": { escritura: true, roles: { administracion: "ciclo" } },
  "delegacion:gestionar": { escritura: true, roles: { administracion: "ciclo", ...coordinacion }, propia: true },
  "consentimiento:registrar": { escritura: true, roles: { ...coordinacion, familia: "apoderados" } },
  "consentimiento:retirar": { escritura: true, roles: { ...coordinacion, familia: "apoderados" } },
  "auditoria:leer": { escritura: false, roles: { administracion: "ciclo" } },
  "aviso:publicar": { escritura: true, roles: coordinacion },
  "aviso:leer": { escritura: false, roles: { ...coordinacion, catequista: "grupos" } },
  "avisos-coordinacion:leer": { escritura: false, roles: coordinacion },
  "inscripcion:gestionar": { escritura: true, roles: coordinacion },
  "perfil:leer": { escritura: false, roles: lectura },
  "restringido:leer": { escritura: false, roles: { ...coordinacion, catequista: "grupos" } },
  "restringido:escribir": { escritura: true, roles: coordinacion },
  "documento:leer": { escritura: false, roles: lectura },
  "documento:escribir": { escritura: true, roles: coordinacion },
  "grupo:gestionar": { escritura: true, roles: coordinacion },
  "grupo:leer": { escritura: false, roles: { ...coordinacion, catequista: "grupos" } },
  "apoderado:gestionar": { escritura: true, roles: coordinacion },
  "carne:gestionar": { escritura: true, roles: coordinacion },
  "sincronizacion:operar": { escritura: true, roles: { ...coordinacion, catequista: "ciclo" } },
  "nomina:leer": { escritura: false, roles: { ...coordinacion, catequista: "ciclo" } },
  "asistencia:escanear": { escritura: true, roles: { catequista: "ciclo" } },
  "asistencia:pasar-lista": { escritura: true, roles: { catequista: "ciclo" } },
  "asistencia:manual": { escritura: true, roles: { catequista: "grupos" } },
  "asistencia:corregir": { escritura: true, roles: { ...coordinacion, catequista: "grupos" } },
  "asistencia:leer": { escritura: false, roles: consultaOperativa },
  "reporte:leer": { escritura: false, roles: { ...coordinacion, supervision: "ciclo" } },
  "riesgo:leer": { escritura: false, roles: { ...coordinacion, catequista: "grupos" } },
  "asistente:consultar": { escritura: false, roles: { administracion: "ciclo", ...consultaOperativa } },
  "asistencia:avisos": { escritura: true, roles: coordinacion },
  "actividad:gestionar": { escritura: true, roles: coordinacion },
  "ciclo:gestionar": { escritura: true, roles: { administracion: "ciclo" } },
  "justificacion:leer": { escritura: false, roles: consultaOperativa },
  // La familia solo actúa sobre sus hijos; la coordinación envía en nombre de un apoderado (RF-406).
  "justificacion:familia": { escritura: false, roles: { familia: "apoderados" } },
  "justificacion:enviar": { escritura: true, roles: { familia: "apoderados", ...coordinacion } },
  "justificacion:bandeja": { escritura: false, roles: { ...coordinacion, supervision: "ciclo" } },
  "justificacion:historial": { escritura: false, roles: { ...coordinacion, catequista: "grupos", supervision: "ciclo" } },
  "justificacion:plazo-leer": { escritura: false, roles: { ...coordinacion, catequista: "ciclo", supervision: "ciclo" } },
  "justificacion:revisar": { escritura: true, roles: coordinacion },
  "justificacion:registrar-en-nombre": { escritura: true, roles: coordinacion },
  "justificacion:configurar-plazo": { escritura: true, roles: coordinacion },
  "evidencia:leer": { escritura: false, roles: { ...coordinacion, catequista: "grupos", supervision: "ciclo" } },
  "avance:leer": { escritura: false, roles: consultaOperativa },
  "aptitud:leer": { escritura: false, roles: consultaOperativa },
  "exportacion:generar": { escritura: false, roles: { ...coordinacion, supervision: "ciclo" } },
} as const satisfies Record<string, Permiso>;
export type Accion = keyof typeof MATRIZ_PERMISOS;
export function permisoPara(accion: string): Permiso | undefined {
  return Object.hasOwn(MATRIZ_PERMISOS, accion) ? MATRIZ_PERMISOS[accion as Accion] : undefined;
}

/**
 * Roles que se pueden asignar desde Cuentas. La administracion puede todos;
 * la coordinacion solo catequista (S-19). La familia queda fuera a proposito:
 * una cuenta de familia necesita un apoderado vinculado a un catequizando y
 * solo la inscripcion lo crea; desde Cuentas la API la rechaza.
 */
export function rolesAsignables(rolesPropios: readonly Rol[]): Rol[] {
  if (rolesPropios.includes("administracion")) return ["administracion", "coordinacion", "catequista", "supervision"];
  return ["catequista"];
}
