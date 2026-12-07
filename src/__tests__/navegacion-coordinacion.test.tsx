import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Coordinacion from "@/app/(equipo)/coordinacion";
import ListaGrupos from "@/app/coordinacion/grupos/index";
import type { ContextoAcceso, Rol } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

afterEach(() => {
  jest.clearAllMocks();
});

function contextoCon(rolesPropios: Rol[]): ContextoAcceso {
  return {
    cuentaId: "cuenta-1",
    credencialId: "credencial-1",
    rolesPropios,
    gruposAsignados: [],
    catequizandosApoderados: [],
    identidadOperativa: "Equipo",
    esMenor: false,
  };
}

test("RF-302: tocar un grupo abre sus carnés, que es la pantalla que existe", async () => {
  const cliente = crearClienteFalso({
    "GET /ciclos/abierto": {
      ciclo: { id: "c-1", nombre: "Ciclo 2026", fechaInicio: "2026-03-01", fechaFin: "2026-12-31", estado: "abierto" },
    },
    "GET /ciclos/c-1/grupos": {
      grupos: [
        {
          id: "grupo-1",
          nombre: "Primera comunión A",
          edadMinima: 8,
          edadMaxima: 10,
          modalidad: "presencial",
          total: 12,
          sinCatequista: false,
        },
      ],
    },
  });

  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto: contextoCon(["coordinacion"]) })} cliente={cliente}>
      <ListaGrupos />
    </ProveedorSesion>
  );

  fireEvent.press(await screen.findByText("Primera comunión A"));

  expect(router.push).toHaveBeenCalledWith("/coordinacion/grupos/grupo-1/carnes");
});

async function montarPanel(rolesPropios: Rol[]) {
  const cargar = jest.fn(async () => ({ tipo: "equipo" as const, contexto: contextoCon(rolesPropios) }));
  render(
    <ProveedorSesion cargar={cargar} cliente={crearClienteFalso({})}>
      <Coordinacion />
    </ProveedorSesion>
  );
  // Los hijos se pintan con roles vacíos hasta que la sesión carga: se espera a que termine.
  await act(async () => {
    await cargar.mock.results[0]?.value;
  });
}

test("RF-109: el panel muestra Auditoría a administración", async () => {
  await montarPanel(["administracion"]);

  expect(screen.getByText("Auditoría")).toBeTruthy();
  expect(screen.getByText("Cuentas")).toBeTruthy();
});

test("RF-109: el panel oculta Auditoría a quien no es administración", async () => {
  await montarPanel(["coordinacion"]);

  expect(screen.getByText("Cuentas")).toBeTruthy();
  expect(screen.queryByText("Auditoría")).toBeNull();
});
