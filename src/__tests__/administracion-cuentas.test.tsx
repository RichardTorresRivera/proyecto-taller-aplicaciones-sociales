import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Alert, Platform, Share } from "react-native";

import FichaCuenta from "@/app/(equipo)/cuentas/[id]";
import NuevaCuenta from "@/app/(equipo)/cuentas/nueva";
import type { ContextoAcceso } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));

jest.mock("expo-crypto", () => ({
  randomUUID: () => "11111111-1111-4111-8111-111111111111",
}));

const contexto: ContextoAcceso = {
  cuentaId: "cuenta-coordinacion",
  credencialId: "credencial-1",
  rolesPropios: ["coordinacion"],
  gruposAsignados: [],
  catequizandosApoderados: [],
  identidadOperativa: "Coordinación",
  esMenor: false,
};

afterEach(() => {
  jest.restoreAllMocks();
});

test("RNF-105: COORD crea una cuenta, asigna el rol y genera el enlace desde la app", async () => {
  const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
  const cliente = crearClienteFalso({
    "POST /cuentas": { id: "cuenta-nueva" },
    "GET /cuentas/cuenta-nueva": {
      id: "cuenta-nueva",
      identidadOperativa: "Luz",
      esMenor: true,
      activa: true,
      roles: ["catequista"],
    },
    "POST /cuentas/cuenta-nueva/enlaces": { url: "https://sigecat.app/acceso/equipo#t=token" },
  });

  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <NuevaCuenta />
    </ProveedorSesion>
  );

  fireEvent.changeText(screen.getByLabelText("Seudónimo"), "Luz");
  fireEvent.press(screen.getByText("Sí"));
  fireEvent.press(screen.getByText("Catequista"));
  fireEvent.changeText(screen.getByLabelText("Nombres reales"), "Ana");
  fireEvent.changeText(screen.getByLabelText("Apellidos reales"), "Pérez");
  fireEvent.press(screen.getByText("Crear la cuenta"));

  await waitFor(() => {
    const alta = cliente.llamadas.find((llamada) => llamada.ruta === "/cuentas");
    expect(alta?.cuerpo).toMatchObject({
      identidadOperativa: "Luz",
      esMenor: true,
      roles: ["catequista"],
      identidadReal: { nombres: "Ana", apellidos: "Pérez" },
    });
  });
  expect(String((cliente.llamadas.find((llamada) => llamada.ruta === "/cuentas")?.cuerpo as { id: string }).id)).toMatch(
    /^[0-9a-f-]{36}$/
  );

  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <FichaCuenta id="cuenta-nueva" />
    </ProveedorSesion>
  );
  fireEvent.press(await screen.findByText("Generar enlace del equipo"));
  fireEvent.press(await screen.findByText("Compartir"));

  await waitFor(() =>
    expect(compartir).toHaveBeenCalledWith({
      message: "https://sigecat.app/acceso/equipo#t=token",
      title: "Tu enlace de SIGECAT",
    })
  );
});

describe("revocar el enlace de una cuenta", () => {
  const ventanaOriginal = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    (globalThis as { window?: unknown }).window = ventanaOriginal;
  });

  function montarFicha() {
    const cliente = crearClienteFalso({
      "GET /cuentas/cuenta-1": {
        id: "cuenta-1",
        identidadOperativa: "Los Andes",
        esMenor: false,
        activa: true,
        roles: ["familia"],
      },
      "POST /cuentas/cuenta-1/enlaces/revocar": undefined,
    });
    render(
      <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
        <FichaCuenta id="cuenta-1" />
      </ProveedorSesion>
    );
    const revocaciones = () => cliente.llamadas.filter((llamada) => llamada.ruta.endsWith("/enlaces/revocar"));
    return { revocaciones };
  }

  test("RNF-105: en nativo pide confirmación y solo revoca el enlace si se acepta", async () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { revocaciones } = montarFicha();

    fireEvent.press(await screen.findByText("Revocar el enlace"));

    expect(alerta).toHaveBeenCalledTimes(1);
    expect(revocaciones()).toHaveLength(0);

    const botones = alerta.mock.calls[0][2] ?? [];
    expect(botones.map((boton) => boton.text)).toEqual(["Cancelar", "Revocar"]);
    botones[1].onPress?.();

    await waitFor(() => expect(revocaciones()).toHaveLength(1));
    expect(await screen.findByText("Enlace revocado.")).toBeTruthy();
  });

  test("RNF-105: en nativo, cancelar no revoca el enlace", async () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const { revocaciones } = montarFicha();

    fireEvent.press(await screen.findByText("Revocar el enlace"));
    alerta.mock.calls[0][2]?.[0].onPress?.();

    expect(revocaciones()).toHaveLength(0);
  });

  test("RNF-105: en web usa window.confirm y revoca el enlace solo si se acepta", async () => {
    jest.replaceProperty(Platform, "OS", "web");
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const confirmar = jest.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    (globalThis as { window?: unknown }).window = { confirm: confirmar };
    const { revocaciones } = montarFicha();

    const boton = await screen.findByText("Revocar el enlace");
    fireEvent.press(boton);
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(revocaciones()).toHaveLength(0);

    fireEvent.press(boton);
    await waitFor(() => expect(revocaciones()).toHaveLength(1));
    expect(alerta).not.toHaveBeenCalled();
  });
});
