import { codificarMensajeEvento, crearMensajeEvento, leerMensajeEvento } from "../../../src/modulos/asistencia/dominio/mensaje-evento";

const evento = { secuencia: 42, tipo: "valor_cambiado", cicloId: "0f8f2b8e-6b7a-4b1e-9a0e-2c3d4e5f6a7b", catequizandoId: "1a2b3c4d-5e6f-4a1b-8c2d-3e4f5a6b7c8d", fecha: "2026-11-29", creadoEn: "2026-11-29T15:00:00.000Z" };

test("RF-1303: el mensaje solo lleva versión, secuencia, tipo, ciclo, niño, fecha y hora", () => {
  const mensaje = crearMensajeEvento({ ...evento, nombres: "Ana", estadisticoId: "x" } as typeof evento);
  expect(Object.keys(mensaje).sort()).toEqual(["catequizandoId", "cicloId", "creadoEn", "fecha", "secuencia", "tipo", "version"]);
});

test("RF-1303: el mensaje viaja en base64 y el consumidor lo recupera igual, como texto o como objeto", () => {
  const mensaje = crearMensajeEvento(evento);
  const codificado = codificarMensajeEvento(mensaje);
  expect(codificado).toMatch(/^[A-Za-z0-9+/]+=*$/);
  const texto = Buffer.from(codificado, "base64").toString("utf8");
  expect(leerMensajeEvento(texto)).toEqual(mensaje);
  expect(leerMensajeEvento(JSON.parse(texto))).toEqual(mensaje);
});

test("RF-1307: un mensaje que no es JSON, de otra versión, con campos extra o sin niño se rechaza", () => {
  const mensaje = crearMensajeEvento(evento);
  expect(leerMensajeEvento("no es json")).toBeNull();
  expect(leerMensajeEvento(null)).toBeNull();
  expect(leerMensajeEvento({ ...mensaje, version: 2 })).toBeNull();
  expect(leerMensajeEvento({ ...mensaje, nombres: "Ana" })).toBeNull();
  expect(leerMensajeEvento({ ...mensaje, catequizandoId: null })).toBeNull();
  expect(leerMensajeEvento({ ...mensaje, cicloId: "no-uuid" })).toBeNull();
  expect(leerMensajeEvento({ ...mensaje, fecha: "29/11/2026" })).toBeNull();
});
