import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Alert, Share } from "react-native";

import FichaCuenta from "@/app/(equipo)/cuentas/[id]";
import type { ContextoAcceso } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

const contexto: ContextoAcceso = {
  cuentaId: "cuenta-coordinacion",
  credencialId: "credencial-1",
  rolesPropios: ["coordinacion"],
  gruposAsignados: [],
  catequizandosApoderados: [],
  identidadOperativa: "Coordinación",
  esMenor: false,
};

const cuenta = {
  id: "cuenta-1",
  identidadOperativa: "Luz",
  esMenor: true,
  activa: true,
  roles: ["catequista"],
};

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));

const URL_ENLACE = "https://sigecat.app/acceso/equipo#t=token";

afterEach(() => {
  jest.restoreAllMocks();
  (Clipboard.setStringAsync as jest.Mock).mockClear();
});

function montarFicha(respuestas: Record<string, unknown> = {}) {
  const cliente = crearClienteFalso({
    "GET /cuentas/cuenta-1": cuenta,
    "POST /cuentas/cuenta-1/enlaces": { url: URL_ENLACE },
    ...respuestas,
  });
  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <FichaCuenta id="cuenta-1" />
    </ProveedorSesion>
  );
  return cliente;
}

test("RF-110: tras emitir, el enlace queda a la vista y compartir usa la hoja del sistema", async () => {
  const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction" } as never);
  montarFicha();

  fireEvent.press(await screen.findByText("Generar enlace del equipo"));

  expect(await screen.findByText(URL_ENLACE)).toBeTruthy();
  expect(compartir).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText("Compartir"));

  await waitFor(() =>
    expect(compartir).toHaveBeenCalledWith({ message: URL_ENLACE, title: "Tu enlace de SIGECAT" })
  );
});

test("RF-110: si la hoja de compartir falla, el enlace sigue visible y no hay error", async () => {
  const compartir = jest.spyOn(Share, "share").mockRejectedValue(new Error("cancelado"));
  montarFicha();

  fireEvent.press(await screen.findByText("Generar enlace del equipo"));
  fireEvent.press(await screen.findByText("Compartir"));

  await waitFor(() => expect(compartir).toHaveBeenCalled());
  expect(screen.getByText(URL_ENLACE)).toBeTruthy();
  expect(screen.queryByText(/No pudimos generar el enlace/)).toBeNull();
});

test("RF-110: Copiar envía el enlace al portapapeles", async () => {
  montarFicha();

  fireEvent.press(await screen.findByText("Generar enlace del equipo"));
  fireEvent.press(await screen.findByText("Copiar"));

  await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(URL_ENLACE));
  expect(await screen.findByText("Enlace copiado.")).toBeTruthy();
});

test("RF-110: la ficha solo se recarga al cerrar el aviso, no al emitir", async () => {
  const cliente = montarFicha();

  fireEvent.press(await screen.findByText("Generar enlace del equipo"));
  expect(await screen.findByText(URL_ENLACE)).toBeTruthy();
  const lecturas = () => cliente.llamadas.filter((llamada) => llamada.metodo === "GET").length;
  expect(lecturas()).toBe(1);

  fireEvent.press(screen.getByText("Ya lo guardé"));

  await waitFor(() => expect(lecturas()).toBe(2));
  expect(screen.queryByText(URL_ENLACE)).toBeNull();
});

test("RF-111: si revocar falla, la ficha muestra el error", async () => {
  jest.spyOn(Alert, "alert").mockImplementation((_titulo, _mensaje, botones) => {
    botones?.find((boton) => boton.text === "Revocar")?.onPress?.();
  });
  montarFicha({ "POST /cuentas/cuenta-1/enlaces/revocar": new Error("500") });

  fireEvent.press(await screen.findByText("Revocar el enlace"));

  expect(await screen.findByText("No pudimos revocar el enlace. Inténtalo otra vez.")).toBeTruthy();
});

test("RF-111: revocar desde la ficha pide confirmación y llama al endpoint", async () => {
  const cliente = crearClienteFalso({
    "GET /cuentas/cuenta-1": cuenta,
    "POST /cuentas/cuenta-1/enlaces/revocar": {},
  });

  const alert = jest.spyOn(Alert, "alert").mockImplementation((_titulo, _mensaje, botones) => {
    const revocar = botones?.find((boton) => boton.text === "Revocar");
    revocar?.onPress?.();
  });

  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <FichaCuenta id="cuenta-1" />
    </ProveedorSesion>
  );

  fireEvent.press(await screen.findByText("Revocar el enlace"));

  await waitFor(() => expect(alert).toHaveBeenCalled());
  expect(String(alert.mock.calls[0]?.[1] ?? "")).toContain("dejará de funcionar");
  await waitFor(() =>
    expect(cliente.llamadas.some((llamada) => llamada.ruta === "/cuentas/cuenta-1/enlaces/revocar")).toBe(true)
  );
});
