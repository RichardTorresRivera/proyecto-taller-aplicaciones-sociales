import { procesarEventoCola } from "../../../src/modulos/riesgo/aplicacion/procesar-evento-cola";
import * as transaccion from "../../../src/compartido/bd/transaccion";
import * as recalculo from "../../../src/modulos/riesgo/aplicacion/recalcular-riesgo";

const mensaje = { version: 1, secuencia: 7, tipo: "valor_cambiado", cicloId: "0f8f2b8e-6b7a-4b1e-9a0e-2c3d4e5f6a7b", catequizandoId: "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d", fecha: "2026-11-29", creadoEn: "2026-11-29T15:00:00.000Z" };
const contexto = () => ({ log: jest.fn(), warn: jest.fn() });
afterEach(() => jest.restoreAllMocks());

test("RF-1307: un mensaje inválido se descarta sin abrir transacción ni lanzar error (no se reintenta)", async () => {
  const tx = jest.spyOn(transaccion, "enTransaccion");
  const ctx = contexto();
  await expect(procesarEventoCola({ basura: true }, ctx)).resolves.toBeNull();
  expect(tx).not.toHaveBeenCalled();
  expect(ctx.warn).toHaveBeenCalledWith("evento de asistencia descartado: mensaje inválido");
});

test("RF-1307: un fallo de base de datos se relanza para que la cola reintente", async () => {
  jest.spyOn(transaccion, "enTransaccion").mockRejectedValue(new Error("conexion"));
  await expect(procesarEventoCola(mensaje, contexto())).rejects.toThrow("conexion");
});

test("RNF-1302: el log solo lleva la secuencia y el resultado, nunca el niño ni el ciclo", async () => {
  jest.spyOn(transaccion, "enTransaccion").mockImplementation(async operacion => operacion({} as never));
  jest.spyOn(recalculo, "recalcularRiesgoPorEvento").mockResolvedValue({ estado: "recalculado", paso: "contacto", abierta: "contacto", cerrada: null });
  const ctx = contexto();
  await procesarEventoCola(JSON.stringify(mensaje), ctx);
  const escrito = JSON.stringify([...ctx.log.mock.calls, ...ctx.warn.mock.calls]);
  expect(ctx.log).toHaveBeenCalledWith("evento de asistencia 7: recalculado");
  expect(escrito).not.toContain(mensaje.catequizandoId);
  expect(escrito).not.toContain(mensaje.cicloId);
});
