import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import FichaCuenta from "@/app/(equipo)/cuentas/[id]";
import NuevaCuenta from "@/app/(equipo)/cuentas/nueva";
import type { ContextoAcceso } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

jest.mock("expo-crypto", () => ({
  randomUUID: () => "33333333-3333-4333-8333-333333333333",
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

function montar(cliente = crearClienteFalso({ "POST /cuentas": { id: "cuenta-nueva" } })) {
  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <NuevaCuenta />
    </ProveedorSesion>
  );
  return cliente;
}

test("RF-105: el alta exige seudónimo si la persona es menor", async () => {
  const cliente = montar();

  fireEvent.changeText(screen.getByLabelText("Seudónimo"), "Ana Pérez");
  fireEvent.press(screen.getByText("Sí"));
  fireEvent.press(screen.getByText("Catequista"));
  fireEvent.changeText(screen.getByLabelText("Nombres reales"), "Ana");
  fireEvent.changeText(screen.getByLabelText("Apellidos reales"), "Pérez");
  fireEvent.press(screen.getByText("Crear la cuenta"));

  expect(
    await screen.findByText("Un menor necesita un seudónimo distinto de su nombre real.")
  ).toBeTruthy();
  expect(cliente.llamadas.filter((llamada) => llamada.ruta === "/cuentas")).toHaveLength(0);
});

test("RF-102: COORD solo puede elegir el rol catequista; las familias se crean al inscribir", async () => {
  montar();

  expect(await screen.findByText("Catequista")).toBeTruthy();
  expect(screen.queryByText("Familia")).toBeNull();
  expect(screen.queryByText("Administración")).toBeNull();
  expect(screen.queryByText("Supervisión")).toBeNull();
  expect(screen.getByText("Las familias se crean al inscribir al catequizando.")).toBeTruthy();
});

const fichaNueva = {
  id: "cuenta-nueva",
  identidadOperativa: "Los Andes",
  esMenor: false,
  activa: true,
  roles: ["familia"],
};

test("RF-105: tras crear la cuenta se abre su ficha con el id nuevo para generar el enlace", async () => {
  const cliente = montar();

  fireEvent.changeText(screen.getByLabelText("Seudónimo"), "Los Andes");
  fireEvent.press(screen.getByText("No"));
  fireEvent.press(screen.getByText("Catequista"));
  fireEvent.press(screen.getByText("Crear la cuenta"));

  await waitFor(() => {
    expect(router.replace).toHaveBeenCalledWith({
      pathname: "/cuentas/[id]",
      params: { id: "33333333-3333-4333-8333-333333333333", nueva: "1" },
    });
  });
  const alta = cliente.llamadas.find((llamada) => llamada.ruta === "/cuentas");
  expect((alta?.cuerpo as { id: string }).id).toBe("33333333-3333-4333-8333-333333333333");
});

test("RF-105: la ficha de una cuenta recién creada avisa que el enlace se muestra una sola vez", async () => {
  const cliente = crearClienteFalso({ "GET /cuentas/cuenta-nueva": fichaNueva });

  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <FichaCuenta id="cuenta-nueva" nueva />
    </ProveedorSesion>
  );

  expect(await screen.findByText("Genera el enlace aquí, se muestra una sola vez.")).toBeTruthy();
});

test("RF-105: la ficha de una cuenta ya existente no repite ese aviso", async () => {
  const cliente = crearClienteFalso({ "GET /cuentas/cuenta-nueva": fichaNueva });

  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <FichaCuenta id="cuenta-nueva" />
    </ProveedorSesion>
  );

  expect(await screen.findByText("Los Andes")).toBeTruthy();
  expect(screen.queryByText("Genera el enlace aquí, se muestra una sola vez.")).toBeNull();
});
