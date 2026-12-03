import type { InvocationContext } from "@azure/functions";
import { enTransaccion } from "../../../compartido/bd/transaccion";
import { leerMensajeEvento } from "../../asistencia/dominio/mensaje-evento";
import { recalcularRiesgoPorEvento, type ResultadoRecalculo } from "./recalcular-riesgo";

/**
 * Un mensaje inválido no mejora al reintentarlo: se descarta. Un fallo de base de datos se
 * relanza para que la cola reintente y luego lo pase a la cola poison (RF-1307).
 * Los logs solo llevan la secuencia (RNF-1302).
 */
export async function procesarEventoCola(entrada: unknown, contexto: Pick<InvocationContext, "log" | "warn">, reloj: () => Date = () => new Date()): Promise<ResultadoRecalculo | null> {
  const mensaje = leerMensajeEvento(entrada);
  if (!mensaje) { contexto.warn("evento de asistencia descartado: mensaje inválido"); return null; }
  const resultado = await enTransaccion(tx => recalcularRiesgoPorEvento(mensaje, reloj(), tx));
  contexto.log(`evento de asistencia ${mensaje.secuencia}: ${resultado.estado}`);
  return resultado;
}
