import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import NuevaInscripcion from "@/app/coordinacion/inscripcion/nueva";
import type { ContextoAcceso } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

// Sin simulaciones de dominio: validarInscripcion, el formulario, el consentimiento y el selector de grupo son los reales.
// Solo se simula la API, la navegación y los UUID (expo-crypto necesita el módulo nativo).
jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));
jest.mock("expo-crypto", () => {
  let n = 0;
  return { randomUUID: () => `uuid-${++n}` };
});

const contexto: ContextoAcceso = {
  cuentaId: "cuenta-coordinacion",
  credencialId: "credencial-1",
  rolesPropios: ["coordinacion"],
  gruposAsignados: [],
  catequizandosApoderados: [],
  identidadOperativa: "Coordinación",
  esMenor: false,
};

const CICLO = { ciclo: { id: "ciclo-1", nombre: "Ciclo 2026", fechaInicio: "2026-03-01", fechaFin: "2026-12-31", estado: "abierto" } };
const TEXTO = {
  id: "texto-1",
  version: "v1",
  contenido: "Autorizo el tratamiento de los datos del niño.",
  contenidoSha256: "a".repeat(64),
  incluyeClausulaConstancia: true,
  vigenteDesde: "2026-01-01T00:00:00.000Z",
};
const GRUPO = { id: "grupo-1", nombre: "Primera comunión A", edadMinima: 8, edadMaxima: 10, modalidad: "presencial", total: 12, sinCatequista: false };
const EXITO = {
  inscripcionId: "inscripcion-1",
  catequizandoId: "nuevo-1",
  codigoCarne: "SGC1:nuevo-1:1",
  enlaces: [{ apoderadoId: "apoderado-1", url: "https://sigecat.app/acceso/familia#t=token" }],
};

type Llamada = { metodo: string; ruta: string; cuerpo?: unknown };

/** La API simulada: responde por ruta y deja constancia de lo que recibió. */
function montar({ sugerenciasFallan = 0 }: { sugerenciasFallan?: number } = {}) {
  const llamadas: Llamada[] = [];
  let fallosPendientes = sugerenciasFallan;
  const cliente = {
    solicitar: async (metodo: string, ruta: string, cuerpo?: unknown) => {
      llamadas.push({ metodo, ruta, cuerpo });
      if (ruta === "/ciclos/abierto") return CICLO;
      if (ruta === "/consentimientos/texto-vigente") return TEXTO;
      if (ruta === "/grupos/sugerencias") {
        if (fallosPendientes-- > 0) throw new TypeError("Network request failed");
        return { grupos: [GRUPO] };
      }
      if (ruta === "/inscripciones") return EXITO;
      throw new Error(`sin respuesta para ${metodo} ${ruta}`);
    },
  };
  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente as never}>
      <NuevaInscripcion />
    </ProveedorSesion>
  );
  return { de: (ruta: string) => llamadas.filter((l) => l.ruta === ruta) };
}

async function llenarNino(fecha: string) {
  fireEvent.changeText(await screen.findByLabelText("Nombres"), "Ana");
  fireEvent.changeText(screen.getByLabelText("Apellidos"), "Ríos");
  fireEvent.changeText(screen.getByLabelText("Fecha de nacimiento"), fecha);
  fireEvent.press(screen.getByText("Femenino"));
}

async function llenarApoderadoYAceptarConsentimiento() {
  fireEvent.changeText(await screen.findByLabelText("Nombres del apoderado"), "Rosa");
  fireEvent.changeText(screen.getByLabelText("Apellidos del apoderado"), "Ríos");
  fireEvent.changeText(screen.getByLabelText("Teléfono o contacto"), "999888777");
  fireEvent.press(screen.getByText("Siguiente: Consentimiento"));
  expect(await screen.findByText("Versión v1")).toBeTruthy();
  fireEvent.press(screen.getByText("El apoderado acepta"));
  fireEvent.press(screen.getByText("Siguiente: Grupo"));
}

afterEach(() => jest.clearAllMocks());

test("RF-202: recorre los 5 pasos con la validación real y llega a Ver carné", async () => {
  const api = montar();

  expect(await screen.findByText("Paso 1 de 4: Datos del niño")).toBeTruthy();
  await llenarNino("20170501");
  expect(await screen.findByText("Edad al inicio del ciclo: 8 años")).toBeTruthy();
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));

  expect(await screen.findByText("Paso 2 de 4: Apoderado")).toBeTruthy();
  await llenarApoderadoYAceptarConsentimiento();

  expect(await screen.findByText("Paso 4 de 4: Grupo sugerido")).toBeTruthy();
  expect(api.de("/grupos/sugerencias")[0].cuerpo).toEqual({ fechaNacimiento: "2017-05-01", sexo: "femenino" });
  fireEvent.press(await screen.findByText("Seleccionar"));
  fireEvent.press(screen.getByText("Inscribir"));

  expect(await screen.findByText("Inscripción completada")).toBeTruthy();
  expect(screen.getByText("https://sigecat.app/acceso/familia#t=token")).toBeTruthy();
  fireEvent.press(screen.getByText("Ver carné"));
  expect(router.push).toHaveBeenCalledWith("/catequizandos/nuevo-1/carne");

  const [{ cuerpo }] = api.de("/inscripciones");
  expect(cuerpo).toMatchObject({
    grupoId: "grupo-1",
    nino: { nombres: "Ana", apellidos: "Ríos", fechaNacimiento: "2017-05-01", sexo: "femenino", bautizado: false },
    consentimiento: { textoId: "texto-1", canal: "presencial" },
    edadFueraRangoConfirmada: false,
  });
});

test("RF-202: con campos vacíos el paso 1 avisa y, al completarlos, el botón vuelve a funcionar", async () => {
  montar();

  fireEvent.press(await screen.findByText("Siguiente: Apoderado"));
  expect(await screen.findByText("Completa los campos obligatorios antes de continuar.")).toBeTruthy();
  expect(screen.getByText("Paso 1 de 4: Datos del niño")).toBeTruthy();

  await llenarNino("2017-05-01");
  await waitFor(() => expect(screen.queryByText("Completa los campos obligatorios antes de continuar.")).toBeNull());
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));

  expect(await screen.findByText("Paso 2 de 4: Apoderado")).toBeTruthy();
});

test("RF-202: con una edad fuera de 8 a 13 hay que confirmarla antes de pasar al apoderado", async () => {
  const api = montar();

  await llenarNino("2010-01-15");
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));
  expect(await screen.findByText("Confirmar edad fuera de rango")).toBeTruthy();
  expect(screen.getByText("Paso 1 de 4: Datos del niño")).toBeTruthy();

  fireEvent.press(screen.getByText("Confirmar edad fuera de rango"));
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));
  expect(await screen.findByText("Paso 2 de 4: Apoderado")).toBeTruthy();

  await llenarApoderadoYAceptarConsentimiento();
  fireEvent.press(await screen.findByText("Seleccionar"));
  fireEvent.press(screen.getByText("Inscribir"));
  await screen.findByText("Inscripción completada");
  expect(api.de("/inscripciones")[0].cuerpo).toMatchObject({ edadFueraRangoConfirmada: true });
});

test("RF-202: el paso del apoderado exige sus propios datos y no el consentimiento ni el grupo", async () => {
  montar();

  await llenarNino("2017-05-01");
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));
  await screen.findByText("Paso 2 de 4: Apoderado");

  expect(screen.getByText("Siguiente: Consentimiento").props.accessibilityState?.disabled ?? screen.getByRole("button", { name: "Siguiente: Consentimiento" }).props.accessibilityState?.disabled).toBe(true);
  fireEvent.changeText(screen.getByLabelText("Nombres del apoderado"), "Rosa");
  fireEvent.changeText(screen.getByLabelText("Apellidos del apoderado"), "Ríos");
  fireEvent.changeText(screen.getByLabelText("Teléfono o contacto"), "999888777");
  expect(screen.getByRole("button", { name: "Siguiente: Consentimiento" }).props.accessibilityState?.disabled).toBeFalsy();
  fireEvent.press(screen.getByText("Siguiente: Consentimiento"));
  expect(await screen.findByText("Paso 3 de 4: Consentimiento")).toBeTruthy();
});

test("RF-202: si no cargan los grupos el paso 4 lo dice, no deja inscribir y permite reintentar", async () => {
  const api = montar({ sugerenciasFallan: 1 });

  await llenarNino("2017-05-01");
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));
  await llenarApoderadoYAceptarConsentimiento();

  expect(await screen.findByText("No pudimos consultar el servidor. Revisa tu conexión.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Inscribir" }).props.accessibilityState?.disabled).toBe(true);

  fireEvent.press(screen.getByText("Reintentar"));
  fireEvent.press(await screen.findByText("Seleccionar"));
  expect(screen.getByRole("button", { name: "Inscribir" }).props.accessibilityState?.disabled).toBeFalsy();
  expect(api.de("/grupos/sugerencias")).toHaveLength(2);
});
