import type { Paso } from "./tipos";

export type TipoAlerta = "contacto" | "citacion" | "alerta_retiro";
export type MotivoCierreAlerta = "atendida_ficha" | "retiro_confirmado" | "ya_no_aplica" | "superada";
export type TransicionAlerta = { cerrar: MotivoCierreAlerta | null; abrir: TipoAlerta | null };

const ALERTA_POR_PASO: Readonly<Record<Paso, TipoAlerta | null>> = {
  sin_riesgo: null,
  contacto: "contacto",
  citacion: "citacion",
  seguimiento: null,
  alerta_retiro: "alerta_retiro",
  retirado: null,
};

// Citación y seguimiento comparten nivel: los separa la ficha firmada, no el conteo.
const NIVEL: Readonly<Record<Paso, number>> = {
  sin_riesgo: 0,
  contacto: 1,
  citacion: 2,
  seguimiento: 2,
  alerta_retiro: 3,
  retirado: 4,
};

export const alertaDelPaso = (paso: Paso): TipoAlerta | null => ALERTA_POR_PASO[paso];

function motivoCierre(anterior: Paso, nuevo: Paso): MotivoCierreAlerta {
  if (nuevo === "retirado") return "retiro_confirmado";
  if (anterior === "citacion" && nuevo === "seguimiento") return "atendida_ficha";
  return NIVEL[nuevo] > NIVEL[anterior] ? "superada" : "ya_no_aplica";
}

/**
 * Solo un cambio de paso abre o cierra alertas: así reprocesar el mismo evento no
 * reabre una alerta que el equipo ya atendió (D-1304).
 */
export function transicionAlerta(anterior: Paso, nuevo: Paso, hayAlertaAbierta: boolean): TransicionAlerta {
  if (anterior === nuevo) return { cerrar: null, abrir: null };
  return { cerrar: hayAlertaAbierta ? motivoCierre(anterior, nuevo) : null, abrir: alertaDelPaso(nuevo) };
}
