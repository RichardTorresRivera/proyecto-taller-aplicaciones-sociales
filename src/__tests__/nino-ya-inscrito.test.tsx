import { fireEvent, render, screen } from "@testing-library/react-native";

import { NinoYaInscrito } from "@/components/catequizandos/nino-ya-inscrito";

function montar(catequizandoId: string | null) {
  const acciones = { alVerCarne: jest.fn(), alVerPerfil: jest.fn(), alInscribirOtro: jest.fn() };
  render(<NinoYaInscrito catequizandoId={catequizandoId} {...acciones} />);
  return acciones;
}

test("RF-202: con el id del niño existente ofrece su carné y su perfil", () => {
  const acciones = montar("existente-1");

  expect(screen.getByText("Este niño ya tiene un perfil registrado")).toBeTruthy();
  fireEvent.press(screen.getByText("Ver carné"));
  fireEvent.press(screen.getByText("Ver perfil"));
  expect(acciones.alVerCarne).toHaveBeenCalledTimes(1);
  expect(acciones.alVerPerfil).toHaveBeenCalledTimes(1);
});

test("RF-202: sin id no hay Ver carné, que no llevaría a ninguna parte", () => {
  const acciones = montar(null);

  expect(screen.getByText("Este niño ya tiene un perfil registrado")).toBeTruthy();
  expect(screen.queryByText("Ver carné")).toBeNull();
  fireEvent.press(screen.getByText("Buscar su perfil"));
  expect(acciones.alVerPerfil).toHaveBeenCalledTimes(1);
});
