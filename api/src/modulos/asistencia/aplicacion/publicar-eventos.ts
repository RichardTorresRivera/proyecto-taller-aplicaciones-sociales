import type { Tx } from "../../../compartido/bd/transaccion";
import { enTransaccion } from "../../../compartido/bd/transaccion";
import { COLA_EVENTOS_ASISTENCIA, codificarMensajeEvento, crearMensajeEvento } from "../dominio/mensaje-evento";

export interface ColaEventos { enviar(texto: string): Promise<void> }
export type ResultadoPublicacion = { omitida: boolean; publicados: number; saltados: number; desde: number; hasta: number };

const BLOQUEO_RELEVO = 1301001;
export const TAMANO_LOTE = 100;
export const MAXIMO_LOTES = 10;

type FilaEvento = { secuencia: string; tipo: string; ciclo_id: string; catequizando_id: string | null; fecha: string; creado_en: Date };

async function publicarEnTx(cola: ColaEventos, tx: Tx, destino: string): Promise<{ resultado: ResultadoPublicacion; fallo?: unknown }> {
  // Un segundo relevo concurrente no espera: termina y deja publicar al primero (RF-1302).
  const bloqueo = await tx.query<{ ok: boolean }>("SELECT pg_try_advisory_xact_lock($1) AS ok", [BLOQUEO_RELEVO]);
  if (!bloqueo.rows[0]?.ok) return { resultado: { omitida: true, publicados: 0, saltados: 0, desde: 0, hasta: 0 } };
  await tx.query("INSERT INTO cursor_publicacion_evento(destino) VALUES($1) ON CONFLICT DO NOTHING", [destino]);
  const cursor = await tx.query<{ ultima_secuencia: string }>("SELECT ultima_secuencia FROM cursor_publicacion_evento WHERE destino=$1 FOR UPDATE", [destino]);
  const desde = Number(cursor.rows[0]!.ultima_secuencia);
  let hasta = desde, publicados = 0, saltados = 0, fallo: unknown;
  lotes: for (let lote = 0; lote < MAXIMO_LOTES; lote++) {
    const eventos = await tx.query<FilaEvento>("SELECT secuencia,tipo,ciclo_id,catequizando_id,fecha::text,creado_en FROM evento_asistencia WHERE secuencia>$1 ORDER BY secuencia LIMIT $2", [hasta, TAMANO_LOTE]);
    for (const fila of eventos.rows) {
      const secuencia = Number(fila.secuencia);
      if (fila.catequizando_id) {
        const mensaje = crearMensajeEvento({ secuencia, tipo: fila.tipo, cicloId: fila.ciclo_id, catequizandoId: fila.catequizando_id, fecha: fila.fecha, creadoEn: fila.creado_en.toISOString() });
        try { await cola.enviar(codificarMensajeEvento(mensaje)); } catch (error) { fallo = error; break lotes; }
        publicados++;
      } else saltados++;
      hasta = secuencia;
    }
    if (eventos.rows.length < TAMANO_LOTE) break;
  }
  if (hasta !== desde) await tx.query("UPDATE cursor_publicacion_evento SET ultima_secuencia=$2,actualizado_en=clock_timestamp() WHERE destino=$1", [destino, hasta]);
  return { resultado: { omitida: false, publicados, saltados, desde, hasta }, fallo };
}

/**
 * Relevo de la bandeja `evento_asistencia` a la cola (D-1301). El cursor parcial se confirma
 * antes de relanzar un fallo de envío, para no repetir lo que la cola ya aceptó.
 */
export async function publicarEventosAsistencia(cola: ColaEventos, destino = COLA_EVENTOS_ASISTENCIA): Promise<ResultadoPublicacion> {
  const { resultado, fallo } = await enTransaccion(tx => publicarEnTx(cola, tx, destino));
  if (fallo) throw new Error(`publicacion_eventos_interrumpida:${resultado.hasta}`, { cause: fallo });
  return resultado;
}
