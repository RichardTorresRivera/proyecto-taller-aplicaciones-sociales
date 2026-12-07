import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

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
function montar() {
  const llamadas: Llamada[] = [];
  const cliente = {
    solicitar: async (metodo: string, ruta: string, cuerpo?: unknown) => {
      llamadas.push({ metodo, ruta, cuerpo });
      if (ruta === "/ciclos/abierto") return CICLO;
      if (ruta === "/consentimientos/texto-vigente") return TEXTO;
      if (ruta === "/grupos/sugerencias") return { grupos: [GRUPO] };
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

afterEach(() => jest.clearAllMocks());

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
