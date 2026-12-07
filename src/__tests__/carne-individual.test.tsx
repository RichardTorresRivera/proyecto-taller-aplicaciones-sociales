import { fireEvent, render, screen } from "@testing-library/react-native";

import CarneCatequizando from "@/app/catequizandos/[id]/carne";
import type { ContextoAcceso } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

jest.mock("expo-router", () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" }),
}));

const ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

const contexto: ContextoAcceso = {
  cuentaId: "cuenta-coordinacion",
  credencialId: "credencial-1",
  rolesPropios: ["coordinacion"],
  gruposAsignados: [],
  catequizandosApoderados: [],
  identidadOperativa: "Coordinación",
  esMenor: false,
};

const carne = {
  catequizandoId: ID,
  nombres: "Mateo",
  apellidos: "Vargas",
  grupoId: "grupo-1",
  grupo: "Grupo A",
  emision: 2,
  codigoCarne: `SGC1:${ID}:2`,
};

function montar(respuestas: Record<string, unknown>) {
  const cliente = crearClienteFalso(respuestas);
  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <CarneCatequizando />
    </ProveedorSesion>
  );
  return cliente;
}

test("RF-302: el carné individual se pide con GET /catequizandos/{id}/carne y muestra la tarjeta", async () => {
  const cliente = montar({ [`GET /catequizandos/${ID}/carne`]: carne });

  expect(await screen.findByText("Mateo Vargas")).toBeTruthy();
  expect(screen.getByText("Grupo A")).toBeTruthy();
  expect(screen.getByText("Emisión 2")).toBeTruthy();
  expect(cliente.llamadas.map((llamada) => `${llamada.metodo} ${llamada.ruta}`)).toEqual([`GET /catequizandos/${ID}/carne`]);
});

test("RF-302: si el carné no carga muestra el error y permite reintentar", async () => {
  const cliente = montar({ [`GET /catequizandos/${ID}/carne`]: new TypeError("Network request failed") });

  expect(await screen.findByText("No pudimos consultar el servidor. Revisa tu conexión.")).toBeTruthy();
  fireEvent.press(screen.getByText("Reintentar"));
  await screen.findAllByText("No pudimos consultar el servidor. Revisa tu conexión.");
  expect(cliente.llamadas.length).toBeGreaterThanOrEqual(2);
});
