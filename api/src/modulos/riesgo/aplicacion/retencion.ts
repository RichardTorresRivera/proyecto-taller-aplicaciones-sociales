import type { Tx } from "../../../compartido/bd/transaccion";

// Estado y alertas son una proyección recalculable: se borran en vez de anonimizarse (RF-1308).
async function borrar(columna: "catequizando_id" | "ciclo_id", valor: string, tx: Tx): Promise<number> {
  const alertas = await tx.query(`DELETE FROM riesgo_alerta WHERE ${columna}=$1`, [valor]);
  const estados = await tx.query(`DELETE FROM riesgo_estado WHERE ${columna}=$1`, [valor]);
  return (alertas.rowCount ?? 0) + (estados.rowCount ?? 0);
}

export const participanteRetencionRiesgo = {
  nombre: "riesgo",
  tablas: ["riesgo_estado", "riesgo_alerta"],
  async alRetirarConsentimiento(catequizandoId: string, tx: Tx) { return { blobs: [], cantidad: await borrar("catequizando_id", catequizandoId, tx) }; },
  async alVencerCiclo(cicloId: string, tx: Tx) { return { blobs: [], cantidad: await borrar("ciclo_id", cicloId, tx) }; },
};
