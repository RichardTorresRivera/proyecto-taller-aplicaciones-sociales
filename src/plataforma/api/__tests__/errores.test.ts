import NetInfo from "@react-native-community/netinfo";
import { Platform } from "react-native";

import { explicarError, mensajeDeError, MENSAJE_SIN_ENVIO, tipoDeError, tipoDeErrorConRed } from "../errores";

const http = (estado: number, codigo: string) => Object.assign(new Error(codigo), { estado, codigo });

test("RNF-404: solo un fetch que no salió ni volvió cuenta como sin red", () => {
  expect(tipoDeError(new TypeError("Network request failed"))).toBe("sin_red");
  expect(tipoDeError(new TypeError("Failed to fetch"))).toBe("sin_red");
  expect(tipoDeError(new TypeError("Load failed"))).toBe("sin_red");
  expect(mensajeDeError(new TypeError("Network request failed"), "envio")).toBe(MENSAJE_SIN_ENVIO);
});

test("RNF-404: un TypeError de programación o un error sin causa no se disfrazan de sin conexión", () => {
  expect(tipoDeError(new TypeError("Cannot read properties of undefined"))).toBe("desconocido");
  expect(tipoDeError(new Error("sin red"))).toBe("desconocido");
  expect(tipoDeError("texto")).toBe("desconocido");
  expect(tipoDeError(null)).toBe("desconocido");
  expect(mensajeDeError(new Error("x"))).not.toMatch(/conexión/);
  expect(mensajeDeError(new Error("x"), "envio")).not.toMatch(/Sin conexión/);
});

test("RF-102: 403 fuera_de_alcance se explica como falta de alcance, no como falta de red", () => {
  expect(tipoDeError(http(403, "fuera_de_alcance"))).toBe("sin_alcance");
  expect(tipoDeError(http(403, "error_desconocido"))).toBe("sin_alcance");
  expect(mensajeDeError(http(403, "fuera_de_alcance"))).toBe("Tu rol no puede ver esto.");
  expect(mensajeDeError(http(403, "fuera_de_alcance"), "envio")).toMatch(/Tu rol no puede justificar/);
});

test("RNF-404: cada rechazo del servidor al enviar tiene su propio mensaje", () => {
  const mensajes = [
    mensajeDeError(http(409, "ciclo_no_abierto"), "envio"),
    mensajeDeError(http(400, "no_justificable"), "envio"),
    mensajeDeError(http(400, "evidencia_invalida"), "envio"),
    mensajeDeError(http(429, "limite_excedido"), "envio"),
    mensajeDeError(http(403, "fuera_de_alcance"), "envio"),
    mensajeDeError(http(503, "no_disponible"), "envio"),
  ];
  expect(new Set(mensajes).size).toBe(mensajes.length);
  expect(mensajes.every((mensaje) => mensaje.startsWith("No se envió."))).toBe(true);
  expect(mensajes.some((mensaje) => /Sin conexión/.test(mensaje))).toBe(false);
  expect(mensajes[0]).toMatch(/ciclo abierto/);
  expect(mensajes[1]).toMatch(/ya no se puede justificar/);
  expect(mensajes[2]).toMatch(/foto/);
});

test("RNF-404: un 429 se reconoce aunque el cuerpo no traiga código", () => {
  expect(tipoDeError(http(429, "error_desconocido"))).toBe("limite");
  expect(mensajeDeError(http(429, "error_desconocido"))).toMatch(/muchas consultas/);
});

test("RNF-404: un fallo de subida se distingue del resto", () => {
  expect(tipoDeError(Object.assign(new Error("subida_403"), { codigo: "subida_403" }))).toBe("subida");
  expect(mensajeDeError(Object.assign(new Error("subida_403"), { codigo: "subida_403" }), "envio")).toMatch(/subir la foto/);
});

test("RF-101: sesión vencida, acceso revocado y ciclo cerrado conservan su aviso al consultar", () => {
  expect(mensajeDeError(http(401, "acceso_denegado"))).toBe("Tu sesión ya no sirve. Vuelve a entrar.");
  expect(mensajeDeError(http(401, "credencial_terminada"))).toBe("Tu acceso fue revocado.");
  expect(mensajeDeError(http(409, "ciclo_no_abierto"))).toMatch(/ciclo abierto/);
});

test("RNF-404: el rechazo de fetch que marca el cliente HTTP es sin red, sea cual sea su mensaje", () => {
  const rechazoDeFetch = Object.assign(new Error("mensaje que cambia según el navegador"), { codigo: "sin_red" });
  expect(tipoDeError(rechazoDeFetch)).toBe("sin_red");
  expect(mensajeDeError(rechazoDeFetch, "envio")).toBe(MENSAJE_SIN_ENVIO);
});

describe("en web", () => {
  const plataforma = Platform.OS;
  const navegador = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const conLinea = (onLine: boolean) => Object.defineProperty(globalThis, "navigator", { value: { onLine }, configurable: true });

  beforeEach(() => Object.defineProperty(Platform, "OS", { value: "web", configurable: true }));
  afterEach(() => {
    Object.defineProperty(Platform, "OS", { value: plataforma, configurable: true });
    if (navegador) Object.defineProperty(globalThis, "navigator", navegador);
  });

  test("RNF-404: navigator.onLine === false vuelve sin red un fallo sin respuesta del servidor", () => {
    conLinea(false);
    expect(tipoDeError(new Error("cualquier fallo"))).toBe("sin_red");
  });

  test("RNF-404: con el navegador en línea el mismo fallo sigue siendo desconocido", () => {
    conLinea(true);
    expect(tipoDeError(new Error("cualquier fallo"))).toBe("desconocido");
  });

  test("RNF-404: una respuesta del servidor nunca se toma por falta de red, aunque onLine sea false", () => {
    conLinea(false);
    expect(tipoDeError(http(403, "fuera_de_alcance"))).toBe("sin_alcance");
    expect(tipoDeError(http(503, "no_disponible"))).toBe("servidor");
  });
});

describe("en el celular con NetInfo", () => {
  const netinfo = NetInfo.fetch as jest.Mock;
  afterEach(() => netinfo.mockReset().mockResolvedValue({ isConnected: true }));

  test("RNF-404: NetInfo sin conexión vuelve sin red un fallo que de otro modo sería desconocido", async () => {
    netinfo.mockResolvedValue({ isConnected: false });
    expect(await tipoDeErrorConRed(new Error("cualquier fallo"))).toBe("sin_red");
    expect(await explicarError(new Error("cualquier fallo"), "envio")).toBe(MENSAJE_SIN_ENVIO);
  });

  test("RNF-404: con conexión según NetInfo el mensaje queda genérico, no 'Sin conexión'", async () => {
    netinfo.mockResolvedValue({ isConnected: true });
    expect(await tipoDeErrorConRed(new Error("cualquier fallo"))).toBe("desconocido");
    expect(await explicarError(new Error("cualquier fallo"))).toBe("No pudimos cargar la información. Inténtalo otra vez.");
  });

  test("RNF-404: si NetInfo falla no se afirma que no hay red", async () => {
    netinfo.mockRejectedValue(new Error("módulo nativo"));
    expect(await tipoDeErrorConRed(new Error("cualquier fallo"))).toBe("desconocido");
  });

  test("RNF-404: una respuesta del servidor no consulta NetInfo ni se confunde con falta de red", async () => {
    netinfo.mockResolvedValue({ isConnected: false });
    expect(await tipoDeErrorConRed(http(403, "fuera_de_alcance"))).toBe("sin_alcance");
    expect(await explicarError(http(429, "limite_excedido"), "envio")).toMatch(/muchos intentos/);
  });
});
