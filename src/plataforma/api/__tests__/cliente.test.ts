import { crearClienteHttp } from "../cliente";

type Peticion = { url: string; init: RequestInit };

function respuestaFalsa(estado: number, cuerpo: unknown): Response {
  return {
    ok: estado >= 200 && estado < 300,
    status: estado,
    json: async () => cuerpo,
  } as unknown as Response;
}

function opcionesBase(overrides: Partial<Parameters<typeof crearClienteHttp>[0]> = {}) {
  return {
    urlBase: "https://api.ejemplo/v1",
    claveSuscripcion: "clave-de-suscripcion",
    obtenerToken: async () => "jwt-inicial",
    renovarSesion: async () => "jwt-renovado",
    irASinAcceso: () => undefined,
    ...overrides,
  };
}

test("RF-101: ante 401 el cliente renueva una vez y reintenta", async () => {
  const peticiones: Peticion[] = [];
  const respuestas = [respuestaFalsa(401, { codigo: "acceso_denegado" }), respuestaFalsa(200, { ok: true })];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    peticiones.push({ url, init });
    return respuestas[peticiones.length - 1];
  }) as unknown as typeof fetch;

  const cliente = crearClienteHttp(opcionesBase({ fetchImpl }));

  const resultado = await cliente.solicitar<{ ok: boolean }>("GET", "/yo");

  expect(resultado).toEqual({ ok: true });
  expect(peticiones).toHaveLength(2);
  expect((peticiones[0].init.headers as Record<string, string>).authorization).toBe("Bearer jwt-inicial");
  expect((peticiones[1].init.headers as Record<string, string>).authorization).toBe("Bearer jwt-renovado");
  expect((peticiones[0].init.headers as Record<string, string>)["ocp-apim-subscription-key"]).toBe(
    "clave-de-suscripcion"
  );
  expect(peticiones[0].url).toBe("https://api.ejemplo/v1/yo");
});

test("RF-101: con credencial_terminada el cliente lleva a sin-acceso", async () => {
  const irASinAcceso = jest.fn();
  const renovarSesion = jest.fn(async () => "jwt-renovado");
  const fetchImpl = (async () => respuestaFalsa(401, { codigo: "credencial_terminada" })) as unknown as typeof fetch;

  const cliente = crearClienteHttp(
    opcionesBase({ fetchImpl, irASinAcceso, renovarSesion, contarPendientes: () => 3 })
  );

  await expect(cliente.solicitar("GET", "/yo")).rejects.toMatchObject({
    estado: 401,
    codigo: "credencial_terminada",
  });

  expect(irASinAcceso).toHaveBeenCalledWith(3);
  expect(renovarSesion).not.toHaveBeenCalled();
});

test("RF-101: un 401 en una ruta de acceso no intenta renovar la sesión", async () => {
  const renovarSesion = jest.fn(async () => "jwt-renovado");
  let llamadas = 0;
  const fetchImpl = (async () => {
    llamadas += 1;
    return respuestaFalsa(401, { codigo: "acceso_denegado" });
  }) as unknown as typeof fetch;

  const cliente = crearClienteHttp(opcionesBase({ fetchImpl, renovarSesion }));

  for (const ruta of ["/acceso/renovar", "/acceso/equipo/activar", "/acceso/familia/entrar"]) {
    await expect(cliente.solicitar("POST", ruta, {})).rejects.toMatchObject({ estado: 401, codigo: "acceso_denegado" });
  }
  expect(renovarSesion).not.toHaveBeenCalled();
  expect(llamadas).toBe(3);
});

test("RNF-103: el cliente rechaza una URL base sin HTTPS fuera de desarrollo", () => {
  const insegura = { ...opcionesBase({ urlBase: "http://api.ejemplo/v1" }) };

  expect(() => crearClienteHttp(insegura)).toThrow("url_base_insegura");
  expect(() => crearClienteHttp({ ...insegura, enDesarrollo: true })).not.toThrow();
});

test("RF-402: la subida binaria envía el JPEG tal cual con su content-type, el token y sin JSON", async () => {
  const peticiones: Peticion[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    peticiones.push({ url, init });
    return respuestaFalsa(200, { orden: 1, bytes: 4 });
  }) as unknown as typeof fetch;
  const foto = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

  const cliente = crearClienteHttp(opcionesBase({ fetchImpl }));
  const resultado = await cliente.solicitarBinario<{ orden: number }>("PUT", "/evidencias/e1/archivos/1", foto, "image/jpeg");

  expect(resultado).toEqual({ orden: 1, bytes: 4 });
  expect(peticiones[0].url).toBe("https://api.ejemplo/v1/evidencias/e1/archivos/1");
  expect(peticiones[0].init.method).toBe("PUT");
  expect(peticiones[0].init.body).toBe(foto);
  const cabeceras = peticiones[0].init.headers as Record<string, string>;
  expect(cabeceras["content-type"]).toBe("image/jpeg");
  expect(cabeceras.authorization).toBe("Bearer jwt-inicial");
});

test("RF-402: la subida binaria también renueva la sesión una vez ante un 401 y reintenta el mismo binario", async () => {
  const cuerpos: unknown[] = [];
  const respuestas = [respuestaFalsa(401, { codigo: "acceso_denegado" }), respuestaFalsa(200, { orden: 2, bytes: 1 })];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    cuerpos.push(init.body);
    return respuestas[cuerpos.length - 1];
  }) as unknown as typeof fetch;
  const foto = new Uint8Array([1]);

  const cliente = crearClienteHttp(opcionesBase({ fetchImpl }));
  await cliente.solicitarBinario("PUT", "/evidencias/e1/archivos/2", foto, "image/jpeg");

  expect(cuerpos).toEqual([foto, foto]);
});

test("RNF-404: si fetch rechaza, el error queda marcado como sin red y sin estado HTTP", async () => {
  const fetchImpl = (async () => {
    throw new TypeError("Network request failed");
  }) as unknown as typeof fetch;
  const cliente = crearClienteHttp(opcionesBase({ fetchImpl }));

  const fallo = (await cliente.solicitar("GET", "/yo").catch((error) => error)) as { estado?: number; causa?: unknown };

  expect(fallo).toMatchObject({ codigo: "sin_red", message: "Network request failed" });
  expect(fallo.estado).toBeUndefined();
  expect(fallo.causa).toBeInstanceOf(TypeError);
});
