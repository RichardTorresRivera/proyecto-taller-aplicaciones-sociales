import { Pool, type QueryResult, type QueryResultRow } from "pg";
import { configuracionBaseDatos } from "../config";

let pool: Pool | undefined;
export function obtenerPool(): Pool {
  if (!pool) {
    const connectionString = configuracionBaseDatos().url;
    const max = Math.max(1, Number(process.env.PG_POOL_MAX ?? 3) || 3);
    pool = new Pool({ connectionString, max, idleTimeoutMillis: 10000, connectionTimeoutMillis: 5000, options: "-c timezone=America/Lima -c statement_timeout=15000" });
  }
  return pool;
}
export async function consultar<T extends QueryResultRow = QueryResultRow>(texto: string, valores: unknown[] = []): Promise<QueryResult<T>> {
  return obtenerPool().query<T>(texto, valores);
}
export async function cerrarPool(): Promise<void> {
  if (pool) await pool.end();
  pool = undefined;
}
