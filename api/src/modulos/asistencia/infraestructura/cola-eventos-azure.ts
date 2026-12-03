import { ManagedIdentityCredential } from "@azure/identity";
import { QueueClient } from "@azure/storage-queue";
import type { ColaEventos } from "../aplicacion/publicar-eventos";
import { COLA_EVENTOS_ASISTENCIA } from "../dominio/mensaje-evento";

type Entorno = Readonly<Record<string, string | undefined>>;

/**
 * Usa la misma conexión que el host de Functions: cadena en local (Azurite) e identidad
 * administrada en Azure, sin clave de cuenta ni variables nuevas (RNF-1301).
 */
export function crearClienteCola(entorno: Entorno = process.env, nombre = COLA_EVENTOS_ASISTENCIA): QueueClient {
  const conexion = entorno.AzureWebJobsStorage;
  if (conexion) return new QueueClient(conexion, nombre);
  const servicio = entorno.AzureWebJobsStorage__queueServiceUri
    ?? (entorno.AzureWebJobsStorage__accountName ? `https://${entorno.AzureWebJobsStorage__accountName}.queue.core.windows.net` : undefined);
  if (!servicio) throw new Error("Falta AzureWebJobsStorage o AzureWebJobsStorage__accountName");
  const clientId = entorno.AzureWebJobsStorage__clientId;
  const credencial = clientId ? new ManagedIdentityCredential({ clientId }) : new ManagedIdentityCredential();
  return new QueueClient(`${servicio.replace(/\/$/, "")}/${nombre}`, credencial);
}

export function crearColaEventosAzure(cliente: QueueClient = crearClienteCola()): ColaEventos {
  let creada: Promise<unknown> | undefined;
  return {
    async enviar(texto) {
      // La cola la declara Bicep; crearla aquí cubre Azurite y un despliegue sin ella.
      creada ??= cliente.createIfNotExists().catch(error => { creada = undefined; throw error; });
      await creada;
      await cliente.sendMessage(texto);
    },
  };
}
