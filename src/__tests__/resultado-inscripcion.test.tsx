import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";
import { Alert, Share } from "react-native";

import { ResultadoInscripcion } from "@/components/catequizandos/resultado-inscripcion";
import type { RespuestaInscripcion } from "@/lib/catequizandos/contratos";

jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));

const URL_FAMILIA = "https://sigecat.app/acceso/familia#t=token";

const respuesta: RespuestaInscripcion = {
  inscripcionId: "inscripcion-1",
  catequizandoId: "catequizando-1",
  codigoCarne: "SGC1:catequizando-1:1",
  enlaces: [{ apoderadoId: "apoderado-1", url: URL_FAMILIA }],
};

test("RF-110: al inscribir se muestra el enlace de la familia, que el servidor no repite", async () => {
  render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={jest.fn()} />);

  expect(screen.getByText("Inscripción completada")).toBeTruthy();
  expect(screen.getByText("Enlace de la familia")).toBeTruthy();
  expect(screen.getByText(URL_FAMILIA)).toBeTruthy();

  fireEvent.press(screen.getByText("Copiar"));
  await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith(URL_FAMILIA));
});

test("RF-110: sin enlaces nuevos no se muestra ningún aviso de enlace", () => {
  render(
    <ResultadoInscripcion
      respuesta={{ ...respuesta, enlaces: [] }}
      alVerCarne={jest.fn()}
      alInscribirOtro={jest.fn()}
    />
  );

  expect(screen.queryByText("Copiar")).toBeNull();
  expect(screen.getByText("Código del carné: SGC1:catequizando-1:1")).toBeTruthy();
});

test("RF-110: con varios apoderados cada enlace lleva su propio título", () => {
  render(
    <ResultadoInscripcion
      respuesta={{
        ...respuesta,
        enlaces: [
          { apoderadoId: "apoderado-1", url: URL_FAMILIA },
          { apoderadoId: "apoderado-2", url: `${URL_FAMILIA}2` },
        ],
      }}
      alVerCarne={jest.fn()}
      alInscribirOtro={jest.fn()}
    />
  );

  expect(screen.getByText("Enlace de la familia 1")).toBeTruthy();
  expect(screen.getByText("Enlace de la familia 2")).toBeTruthy();
});

test("RF-202: los botones del cierre avisan a la pantalla", () => {
  const alVerCarne = jest.fn();
  const alInscribirOtro = jest.fn();
  render(<ResultadoInscripcion respuesta={{ ...respuesta, enlaces: [] }} alVerCarne={alVerCarne} alInscribirOtro={alInscribirOtro} />);

  fireEvent.press(screen.getByText("Ver carné"));
  fireEvent.press(screen.getByText("Inscribir otro niño"));

  expect(alVerCarne).toHaveBeenCalledTimes(1);
  expect(alInscribirOtro).toHaveBeenCalledTimes(1);
});

describe("Inscribir otro niño con el enlace de la familia sin guardar", () => {
  afterEach(() => jest.restoreAllMocks());

  test("RF-110: pide confirmación y solo continúa si se acepta", () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const alInscribirOtro = jest.fn();
    render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={alInscribirOtro} />);

    fireEvent.press(screen.getByText("Inscribir otro niño"));

    expect(alerta).toHaveBeenCalledTimes(1);
    expect(alerta.mock.calls[0][0]).toBe("¿Ya guardaste el enlace de la familia?");
    expect(String(alerta.mock.calls[0][1])).toContain("Se perderá");
    expect(alInscribirOtro).not.toHaveBeenCalled();

    const botones = alerta.mock.calls[0][2] ?? [];
    expect(botones.map((boton) => boton.text)).toEqual(["Cancelar", "Sí, ya lo guardé"]);
    botones[1].onPress?.();
    expect(alInscribirOtro).toHaveBeenCalledTimes(1);
  });

  test("RF-110: cancelar la confirmación conserva el enlace a la vista", () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const alInscribirOtro = jest.fn();
    render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={alInscribirOtro} />);

    fireEvent.press(screen.getByText("Inscribir otro niño"));
    alerta.mock.calls[0][2]?.[0].onPress?.();

    expect(alInscribirOtro).not.toHaveBeenCalled();
    expect(screen.getByText(URL_FAMILIA)).toBeTruthy();
  });

  test("RF-110: si ya copió el enlace no vuelve a preguntar", async () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const alInscribirOtro = jest.fn();
    render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={alInscribirOtro} />);

    fireEvent.press(screen.getByText("Copiar"));
    await screen.findByText("Enlace copiado.");
    fireEvent.press(screen.getByText("Inscribir otro niño"));

    expect(alerta).not.toHaveBeenCalled();
    expect(alInscribirOtro).toHaveBeenCalledTimes(1);
  });

  test.each([["sharedAction"], ["dismissedAction"]])("RF-110: abrir Compartir (%s) no marca el enlace como guardado", async (accion) => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const compartir = jest.spyOn(Share, "share").mockResolvedValue({ action: accion } as never);
    const alInscribirOtro = jest.fn();
    render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={alInscribirOtro} />);

    fireEvent.press(screen.getByText("Compartir"));
    await waitFor(() => expect(compartir).toHaveBeenCalled());
    fireEvent.press(screen.getByText("Inscribir otro niño"));

    expect(alerta).toHaveBeenCalledTimes(1);
    expect(alInscribirOtro).not.toHaveBeenCalled();
    expect(screen.queryByText("Enlace guardado.")).toBeNull();
  });

  test("RF-110: si Copiar falla el enlace no cuenta como guardado", async () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    (Clipboard.setStringAsync as jest.Mock).mockRejectedValueOnce(new Error("sin permiso"));
    render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={jest.fn()} />);

    fireEvent.press(screen.getByText("Copiar"));
    await screen.findByText(/No pudimos copiarlo/);
    fireEvent.press(screen.getByText("Inscribir otro niño"));

    expect(alerta).toHaveBeenCalledTimes(1);
  });

  test("RF-110: \"Ya lo guardé\" marca el enlace como guardado y ya no pregunta", () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const alInscribirOtro = jest.fn();
    render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={jest.fn()} alInscribirOtro={alInscribirOtro} />);

    fireEvent.press(screen.getByText("Ya lo guardé"));
    expect(screen.getByText("Enlace guardado.")).toBeTruthy();
    expect(screen.queryByText("Ya lo guardé")).toBeNull();
    expect(screen.getByText(URL_FAMILIA)).toBeTruthy();

    fireEvent.press(screen.getByText("Inscribir otro niño"));
    expect(alerta).not.toHaveBeenCalled();
    expect(alInscribirOtro).toHaveBeenCalledTimes(1);
  });

  test("RF-110: con dos enlaces, copiar solo uno sigue pidiendo confirmación", async () => {
    const alerta = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    render(
      <ResultadoInscripcion
        respuesta={{ ...respuesta, enlaces: [respuesta.enlaces[0], { apoderadoId: "apoderado-2", url: `${URL_FAMILIA}2` }] }}
        alVerCarne={jest.fn()}
        alInscribirOtro={jest.fn()}
      />
    );

    fireEvent.press(screen.getAllByText("Copiar")[0]);
    await screen.findByText("Enlace copiado.");
    fireEvent.press(screen.getByText("Inscribir otro niño"));

    expect(alerta).toHaveBeenCalledTimes(1);
  });
});
