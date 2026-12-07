import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import ListaCuentas from "@/app/(equipo)/cuentas/index";
import type { ContextoAcceso, Rol } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
}));

afterEach(() => {
  jest.clearAllMocks();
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

test("RNF-105: COORD ve desde el celular las cuentas que gestiona", async () => {
  const cliente = crearClienteFalso({
    "GET /cuentas": {
      cuentas: [
        { id: "cuenta-1", identidadOperativa: "Luz", esMenor: true, activa: true, roles: ["catequista"] },
        { id: "cuenta-2", identidadOperativa: "Los Andes", esMenor: false, activa: true, roles: ["familia"] },
      ],
    },
  });

  render(
    <ProveedorSesion
      cargar={async () => ({ tipo: "equipo", contexto })}
      cliente={cliente}
    >
      <ListaCuentas />
    </ProveedorSesion>
  );

  expect(await screen.findByText("Luz")).toBeTruthy();
  expect(screen.getByText("Los Andes")).toBeTruthy();
  expect(screen.getByText("Catequista")).toBeTruthy();
  expect(screen.getByText("Familia")).toBeTruthy();
  expect(screen.queryByText("Administración")).toBeNull();
});

function montarConRoles(rolesPropios: Rol[]) {
  const cliente = crearClienteFalso({ "GET /cuentas": { cuentas: [] } });
  render(
    <ProveedorSesion
      cargar={async () => ({ tipo: "equipo", contexto: { ...contexto, rolesPropios } })}
      cliente={cliente}
    >
      <ListaCuentas />
    </ProveedorSesion>
  );
}

test("RNF-105: ADM sale de la lista de cuentas hacia pasar lista y auditoría", async () => {
  montarConRoles(["administracion"]);

  fireEvent.press(await screen.findByText("Pasar lista"));
  fireEvent.press(screen.getByText("Auditoría"));

  expect(router.push).toHaveBeenCalledWith("/asistencia");
  expect(router.push).toHaveBeenCalledWith("/auditoria");
  expect(screen.queryByText("Panel de coordinación")).toBeNull();
});

test("RNF-105: COORD vuelve al panel de coordinación y no ve pasar lista ni auditoría", async () => {
  montarConRoles(["coordinacion"]);

  fireEvent.press(await screen.findByText("Panel de coordinación"));

  expect(router.push).toHaveBeenCalledWith("/coordinacion");
  expect(screen.queryByText("Pasar lista")).toBeNull();
  expect(screen.queryByText("Auditoría")).toBeNull();
});
