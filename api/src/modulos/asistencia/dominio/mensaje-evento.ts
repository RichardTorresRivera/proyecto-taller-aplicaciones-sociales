import { z } from "zod";

export const COLA_EVENTOS_ASISTENCIA = "eventos-asistencia";
export const VERSION_MENSAJE_EVENTO = 1;

const uuid = z.string().uuid();
const esquemaMensaje = z.object({
  version: z.literal(VERSION_MENSAJE_EVENTO),
  secuencia: z.number().int().positive(),
  tipo: z.string().min(1).max(64),
  cicloId: uuid,
  catequizandoId: uuid,
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  creadoEn: z.string().datetime({ offset: true }),
}).strict();

export type MensajeEventoAsistencia = z.infer<typeof esquemaMensaje>;

/** Solo identificadores y fechas: nunca nombres ni datos restringidos (RF-1303). */
export function crearMensajeEvento(evento: { secuencia: number; tipo: string; cicloId: string; catequizandoId: string; fecha: string; creadoEn: string }): MensajeEventoAsistencia {
  return { version: VERSION_MENSAJE_EVENTO, secuencia: evento.secuencia, tipo: evento.tipo, cicloId: evento.cicloId, catequizandoId: evento.catequizandoId, fecha: evento.fecha, creadoEn: evento.creadoEn };
}

// El disparador de Storage Queue de Functions decodifica base64 por defecto (messageEncoding).
export const codificarMensajeEvento = (mensaje: MensajeEventoAsistencia): string => Buffer.from(JSON.stringify(mensaje), "utf8").toString("base64");

/** El host entrega un objeto si el JSON es válido y un texto si no; se aceptan ambos. */
export function leerMensajeEvento(entrada: unknown): MensajeEventoAsistencia | null {
  let valor = entrada;
  if (typeof entrada === "string") {
    try { valor = JSON.parse(entrada); } catch { return null; }
  }
  const resultado = esquemaMensaje.safeParse(valor);
  return resultado.success ? resultado.data : null;
}
