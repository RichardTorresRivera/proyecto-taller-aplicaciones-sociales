import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as Clipboard from "expo-clipboard";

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
  render(<ResultadoInscripcion respuesta={respuesta} alVerCarne={alVerCarne} alInscribirOtro={alInscribirOtro} />);

  fireEvent.press(screen.getByText("Ver carné"));
  fireEvent.press(screen.getByText("Inscribir otro niño"));

  expect(alVerCarne).toHaveBeenCalledTimes(1);
  expect(alInscribirOtro).toHaveBeenCalledTimes(1);
});
