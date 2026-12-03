import { ManagedIdentityCredential } from "@azure/identity";
import { crearClienteCola, crearColaEventosAzure } from "../../../src/modulos/asistencia/infraestructura/cola-eventos-azure";

test("RNF-1301: en Azure la cola usa la cuenta del host con identidad administrada, sin clave de cuenta", () => {
  const cliente = crearClienteCola({ AzureWebJobsStorage__accountName: "sigecatprod", AzureWebJobsStorage__credential: "managedidentity" });
  expect(cliente.url).toBe("https://sigecatprod.queue.core.windows.net/eventos-asistencia");
  expect(cliente.accountName).toBe("sigecatprod");
  expect((cliente as unknown as { credential: unknown }).credential).toBeInstanceOf(ManagedIdentityCredential);
});

test("RNF-1301: en local usa la misma cadena de conexión del host (Azurite)", () => {
  const cliente = crearClienteCola({ AzureWebJobsStorage: "UseDevelopmentStorage=true" });
  expect(cliente.url).toBe("http://127.0.0.1:10001/devstoreaccount1/eventos-asistencia");
});

test("RNF-1301: sin configuración de almacenamiento falla con un error que no expone valores", () => {
  expect(() => crearClienteCola({})).toThrow("Falta AzureWebJobsStorage o AzureWebJobsStorage__accountName");
});

test("RF-1302: la cola se crea una sola vez y un fallo al crearla se reintenta en el siguiente envío", async () => {
  const createIfNotExists = jest.fn().mockRejectedValueOnce(new Error("red")).mockResolvedValue({});
  const sendMessage = jest.fn().mockResolvedValue({});
  const cola = crearColaEventosAzure({ createIfNotExists, sendMessage } as never);
  await expect(cola.enviar("a")).rejects.toThrow("red");
  await cola.enviar("b");
  await cola.enviar("c");
  expect(createIfNotExists).toHaveBeenCalledTimes(2);
  expect(sendMessage.mock.calls).toEqual([["b"], ["c"]]);
});
