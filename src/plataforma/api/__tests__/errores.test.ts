import { mensajeDeError, MENSAJE_SIN_ENVIO, tipoDeError } from "../errores";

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
