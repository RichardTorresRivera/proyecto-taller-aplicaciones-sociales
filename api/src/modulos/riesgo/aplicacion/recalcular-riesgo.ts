import { transicionAlerta, type MotivoCierreAlerta, type Paso, type TipoAlerta } from "@/lib/riesgo";
import type { Tx } from "../../../compartido/bd/transaccion";
import type { MensajeEventoAsistencia } from "../../asistencia/dominio/mensaje-evento";
import { consultarFaltas } from "../../asistencia/aplicacion/consultar-faltas";
import { obtenerFuenteInscripciones } from "../../asistencia/infraestructura/fuente-inscripciones-pg";
import { cicloAbierto } from "../../ciclos/aplicacion/guardia-ciclo";
import { evaluarRiesgoNino, fechaLima } from "./consultar-lista-riesgo";

export type ResultadoRecalculo =
  | { estado: "ciclo_cerrado" | "inactivo" }
  | { estado: "recalculado"; paso: Paso; abierta: TipoAlerta | null; cerrada: MotivoCierreAlerta | null };

/**
 * Recalcula el estado completo del niño en vez de aplicar el evento: así un mensaje
 * duplicado o fuera de orden deja el mismo resultado (RF-1306, D-1303).
 */
export async function recalcularRiesgoPorEvento(mensaje: MensajeEventoAsistencia, ahora: Date, tx: Tx): Promise<ResultadoRecalculo> {
  const { cicloId, catequizandoId } = mensaje;
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended($1,1301))", [`riesgo:${cicloId}:${catequizandoId}`]);
  if ((await cicloAbierto(tx)) !== cicloId) return { estado: "ciclo_cerrado" };
  const activos = await obtenerFuenteInscripciones().activosEnFecha(cicloId, fechaLima(ahora), tx);
  if (!activos.some(nino => nino.catequizandoId === catequizandoId)) return { estado: "inactivo" };

  const faltas = await consultarFaltas(cicloId, { catequizandoId, ahora: ahora.getTime() }, tx);
  const nuevo = evaluarRiesgoNino(catequizandoId, faltas, ahora);
  const faltasOrigen = JSON.stringify(nuevo.faltasOrigen.map(({ fecha, origen, estado, cantidad }) => ({ fecha, origen, estado, ...(cantidad === undefined ? {} : { cantidad }) })));

  const previo = await tx.query<{ paso: Paso }>("SELECT paso FROM riesgo_estado WHERE ciclo_id=$1 AND catequizando_id=$2 FOR UPDATE", [cicloId, catequizandoId]);
  const abierta = await tx.query<{ id: string }>("SELECT id FROM riesgo_alerta WHERE ciclo_id=$1 AND catequizando_id=$2 AND cerrada_en IS NULL FOR UPDATE", [cicloId, catequizandoId]);
  await tx.query(`INSERT INTO riesgo_estado(ciclo_id,catequizando_id,paso,conteo,sin_ficha,pendientes_justificar,faltas_origen,calculado_en)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)
    ON CONFLICT(ciclo_id,catequizando_id) DO UPDATE SET paso=EXCLUDED.paso,conteo=EXCLUDED.conteo,sin_ficha=EXCLUDED.sin_ficha,
      pendientes_justificar=EXCLUDED.pendientes_justificar,faltas_origen=EXCLUDED.faltas_origen,calculado_en=EXCLUDED.calculado_en,actualizado_en=clock_timestamp()`,
  [cicloId, catequizandoId, nuevo.paso, nuevo.conteo, nuevo.sinFicha, nuevo.pendientesJustificar, faltasOrigen, ahora]);

  const transicion = transicionAlerta(previo.rows[0]?.paso ?? "sin_riesgo", nuevo.paso, Boolean(abierta.rowCount));
  if (transicion.cerrar) {
    await tx.query("UPDATE riesgo_alerta SET cerrada_en=clock_timestamp(),motivo_cierre=$2,actualizado_en=clock_timestamp() WHERE id=$1", [abierta.rows[0]!.id, transicion.cerrar]);
  }
  if (transicion.abrir) {
    await tx.query("INSERT INTO riesgo_alerta(ciclo_id,catequizando_id,tipo,sin_ficha,faltas_origen) VALUES($1,$2,$3,$4,$5::jsonb)", [cicloId, catequizandoId, transicion.abrir, nuevo.sinFicha, faltasOrigen]);
  }
  return { estado: "recalculado", paso: nuevo.paso, abierta: transicion.abrir, cerrada: transicion.cerrar };
}
