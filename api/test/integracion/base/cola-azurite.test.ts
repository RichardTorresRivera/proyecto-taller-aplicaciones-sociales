import { randomUUID } from "node:crypto";
import { crearClienteCola, crearColaEventosAzure } from "../../../src/modulos/asistencia/infraestructura/cola-eventos-azure";
import { codificarMensajeEvento, crearMensajeEvento, leerMensajeEvento } from "../../../src/modulos/asistencia/dominio/mensaje-evento";

test("RF-1302 RF-1303 RNF-1301: el cliente real crea la cola en Azurite, envía en base64 y el mensaje leído es el evento original", async () => {
  const conexion = process.env.AZURITE_PRUEBAS_CONEXION ?? "UseDevelopmentStorage=true";
  const cliente = crearClienteCola({ AzureWebJobsStorage: conexion }, `eventos-prueba-${randomUUID()}`);
  const mensaje = crearMensajeEvento({ secuencia: 1, tipo: "valor_cambiado", cicloId: randomUUID(), catequizandoId: randomUUID(), fecha: "2026-11-29", creadoEn: "2026-11-29T15:00:00.000Z" });
  try {
    await crearColaEventosAzure(cliente).enviar(codificarMensajeEvento(mensaje));
    const recibidos = await cliente.receiveMessages({ numberOfMessages: 5 });
    expect(recibidos.receivedMessageItems).toHaveLength(1);
    const texto = Buffer.from(recibidos.receivedMessageItems[0]!.messageText, "base64").toString("utf8");
    expect(leerMensajeEvento(texto)).toEqual(mensaje);
  } finally {
    await cliente.deleteIfExists();
  }
}, 30000);
