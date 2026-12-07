import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";

import NuevaInscripcion from "@/app/coordinacion/inscripcion/nueva";
import type { ContextoAcceso } from "@/lib/seguridad/contexto-acceso";
import { ProveedorSesion } from "@/plataforma/seguridad/contexto-sesion";

import { crearClienteFalso } from "./soporte/cliente-falso";

jest.mock("expo-router", () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn().mockResolvedValue(true) }));
jest.mock("expo-crypto", () => {
  let n = 0;
  return { randomUUID: () => `uuid-${++n}` };
});
jest.mock("@/components/catequizandos/use-conectividad", () => ({ useConectividad: () => ({ conConexion: true }) }));
const mockValidar = jest.fn((..._args: unknown[]) => ({ bloqueos: [] as string[], advertencias: [] as string[] }));
jest.mock("@/lib/catequizandos/inscripcion", () => ({ validarInscripcion: (...args: unknown[]) => mockValidar(...args) }));

// Los pasos con formularios largos se sustituyen por un botón: aquí se prueba el cierre, no los formularios.
jest.mock("@/components/catequizandos/formulario-inscripcion", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  return {
    FormularioInscripcion: ({ setValores }: { setValores: (v: unknown) => void }) =>
      React.createElement(
        Pressable,
        { accessibilityRole: "button", onPress: () => setValores({ nombres: "Ana", apellidos: "Ríos", fechaNacimiento: "2017-05-01", sexo: "f", bautizado: true }) },
        React.createElement(Text, null, "Llenar niño")
      ),
  };
});
jest.mock("@/components/seguridad/consentimiento", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  return {
    ComponenteConsentimiento: ({ alAceptar }: { alAceptar: (t: { id: string }) => void }) =>
      React.createElement(Pressable, { accessibilityRole: "button", onPress: () => alAceptar({ id: "texto-1" }) }, React.createElement(Text, null, "Aceptar consentimiento")),
  };
});
jest.mock("@/components/catequizandos/selector-grupo-sugerido", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  return {
    SelectorGrupoSugerido: ({ onSeleccionarGrupo }: { onSeleccionarGrupo: (g: unknown) => void }) =>
      React.createElement(
        Pressable,
        { accessibilityRole: "button", onPress: () => onSeleccionarGrupo({ id: "grupo-1", nombre: "Grupo A", edadMinima: 8, edadMaxima: 10, modalidad: "presencial" }) },
        React.createElement(Text, null, "Elegir grupo")
      ),
  };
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

const URL_FAMILIA = "https://sigecat.app/acceso/familia#t=token";
const SUGERENCIAS = { grupos: [{ id: "grupo-1", nombre: "Grupo A", edadMinima: 8, edadMaxima: 10, modalidad: "presencial", total: 12, sinCatequista: false }] };
const CICLO = { ciclo: { id: "ciclo-1", nombre: "Ciclo 2026", fechaInicio: "2026-03-01", fechaFin: "2026-12-31", estado: "abierto" } };

function montar(respuestas: Record<string, unknown>) {
  const cliente = crearClienteFalso({ "GET /ciclos/abierto": CICLO, "POST /grupos/sugerencias": SUGERENCIAS, ...respuestas });
  render(
    <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente}>
      <NuevaInscripcion />
    </ProveedorSesion>
  );
  return cliente;
}

async function recorrerHastaInscribir() {
  fireEvent.press(await screen.findByText("Llenar niño"));
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));
  fireEvent.changeText(await screen.findByLabelText("Nombres del apoderado"), "Rosa");
  fireEvent.changeText(screen.getByLabelText("Apellidos del apoderado"), "Ríos");
  fireEvent.changeText(screen.getByLabelText("Teléfono o contacto"), "999888777");
  fireEvent.press(screen.getByText("Siguiente: Consentimiento"));
  fireEvent.press(await screen.findByText("Aceptar consentimiento"));
  fireEvent.press(screen.getByText("Siguiente: Grupo"));
  fireEvent.press(await screen.findByText("Elegir grupo"));
  fireEvent.press(screen.getByText("Inscribir"));
}

afterEach(() => jest.clearAllMocks());

test("RF-202: el paso de datos valida con el inicio del ciclo abierto, no con una fecha vacía", async () => {
  const cliente = montar({});
  await waitFor(() => expect(cliente.llamadas.some((l) => l.ruta === "/ciclos/abierto")).toBe(true));
  await act(async () => {});

  fireEvent.press(await screen.findByText("Llenar niño"));
  fireEvent.press(screen.getByText("Siguiente: Apoderado"));

  expect(mockValidar).toHaveBeenCalled();
  expect(mockValidar.mock.calls.at(-1)?.[1]).toEqual({ inicioCiclo: "2026-03-01" });
});

test("RF-202: tras inscribir se ve el cierre con el enlace de la familia y Ver carné abre el carné nuevo", async () => {
  montar({
    "POST /inscripciones": {
      inscripcionId: "inscripcion-1",
      catequizandoId: "nuevo-1",
      codigoCarne: "SGC1:nuevo-1:1",
      enlaces: [{ apoderadoId: "apoderado-1", url: URL_FAMILIA }],
    },
  });

  await recorrerHastaInscribir();

  expect(await screen.findByText("Inscripción completada")).toBeTruthy();
  expect(screen.getByText(URL_FAMILIA)).toBeTruthy();
  fireEvent.press(screen.getByText("Ver carné"));
  expect(router.push).toHaveBeenCalledWith("/catequizandos/nuevo-1/carne");
});

describe("duplicado confirmado como el mismo niño", () => {
  const duplicado = Object.assign(new Error("posible_duplicado"), { codigo: "posible_duplicado", referencia: "ref-1" });

  test("RF-202: Ver carné abre el carné del niño que ya existía, no un cierre vacío", async () => {
    const cliente = montar({
      "POST /inscripciones": duplicado,
      "POST /inscripciones/duplicados/confirmar": { referencia: "ref-1", catequizandoId: "existente-1", perfil: {} },
    });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("Sí, es el mismo"));

    expect(await screen.findByText("Este niño ya tiene un perfil registrado")).toBeTruthy();
    expect(screen.queryByText("Inscripción completada")).toBeNull();
    expect(cliente.llamadas.find((l) => l.ruta === "/inscripciones/duplicados/confirmar")?.cuerpo).toEqual({ referencia: "ref-1", esElMismo: true });

    fireEvent.press(screen.getByText("Ver carné"));
    expect(router.push).toHaveBeenCalledWith("/catequizandos/existente-1/carne");

    fireEvent.press(screen.getByText("Ver perfil"));
    expect(router.push).toHaveBeenLastCalledWith("/catequizandos/existente-1");
  });

  test("RF-202: sin id en la respuesta se oculta Ver carné y se ofrece buscar el perfil", async () => {
    montar({
      "POST /inscripciones": duplicado,
      "POST /inscripciones/duplicados/confirmar": { referencia: "ref-1" },
    });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("Sí, es el mismo"));

    expect(await screen.findByText("Este niño ya tiene un perfil registrado")).toBeTruthy();
    expect(screen.queryByText("Ver carné")).toBeNull();
    fireEvent.press(screen.getByText("Buscar su perfil"));
    expect(router.push).toHaveBeenCalledWith("/mis-catequizandos");
  });

  test("RF-202: Inscribir otro niño vuelve al paso 1 y borra el cierre anterior", async () => {
    montar({
      "POST /inscripciones": duplicado,
      "POST /inscripciones/duplicados/confirmar": { referencia: "ref-1", catequizandoId: "existente-1" },
    });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("Sí, es el mismo"));
    fireEvent.press(await screen.findByText("Inscribir otro niño"));

    await waitFor(() => expect(screen.getByText("Paso 1 de 4: Datos del niño")).toBeTruthy());
    expect(screen.queryByText("Este niño ya tiene un perfil registrado")).toBeNull();
  });
});

describe("el apoderado y su consentimiento", () => {
  const exito = { inscripcionId: "inscripcion-1", catequizandoId: "nuevo-1", codigoCarne: "SGC1:nuevo-1:1", enlaces: [] };
  type Cuerpo = { apoderados: { apoderado: { id: string } }[]; consentimiento: { apoderadoId: string } };
  const cuerpos = (cliente: ReturnType<typeof montar>) =>
    cliente.llamadas.filter((l) => l.ruta === "/inscripciones").map((l) => l.cuerpo as Cuerpo);

  test("RF-106: el consentimiento y el apoderado del body llevan el mismo id, o el servidor lo rechaza", async () => {
    const cliente = montar({ "POST /inscripciones": exito });

    await recorrerHastaInscribir();
    await screen.findByText("Inscripción completada");

    const [cuerpo] = cuerpos(cliente);
    expect(cuerpo.apoderados[0].apoderado.id).toBeTruthy();
    expect(cuerpo.consentimiento.apoderadoId).toBe(cuerpo.apoderados[0].apoderado.id);
  });

  test("RF-106: Inscribir otro niño genera un apoderado nuevo, pero de nuevo el mismo para su consentimiento", async () => {
    const cliente = montar({ "POST /inscripciones": exito });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("Inscribir otro niño"));
    await recorrerHastaInscribir();
    await waitFor(() => expect(cuerpos(cliente)).toHaveLength(2));

    const [primero, segundo] = cuerpos(cliente);
    expect(segundo.consentimiento.apoderadoId).toBe(segundo.apoderados[0].apoderado.id);
    expect(segundo.apoderados[0].apoderado.id).not.toBe(primero.apoderados[0].apoderado.id);
  });
});

describe("el registro del consentimiento", () => {
  const exito = { inscripcionId: "inscripcion-1", catequizandoId: "nuevo-1", codigoCarne: "SGC1:nuevo-1:1", enlaces: [] };
  type Cuerpo = { consentimiento: { id: string; textoId: string } };

  test("RF-106: dos inscripciones seguidas registran consentimientos con id propio, distinto del texto aceptado", async () => {
    const cliente = montar({ "POST /inscripciones": exito });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("Inscribir otro niño"));
    await recorrerHastaInscribir();
    await waitFor(() => expect(cliente.llamadas.filter((l) => l.ruta === "/inscripciones")).toHaveLength(2));

    const [primero, segundo] = cliente.llamadas.filter((l) => l.ruta === "/inscripciones").map((l) => l.cuerpo as Cuerpo);
    expect(primero.consentimiento.textoId).toBe("texto-1");
    expect(segundo.consentimiento.textoId).toBe("texto-1");
    expect(primero.consentimiento.id).toBeTruthy();
    expect(segundo.consentimiento.id).toBeTruthy();
    expect(segundo.consentimiento.id).not.toBe(primero.consentimiento.id);
    expect(primero.consentimiento.id).not.toBe(primero.consentimiento.textoId);
    expect(segundo.consentimiento.id).not.toBe(segundo.consentimiento.textoId);
  });
});

describe("duplicado descartado como otro niño", () => {
  const duplicado = () => Object.assign(new Error("posible_duplicado"), { codigo: "posible_duplicado", referencia: "ref-1" });
  const exito = { inscripcionId: "inscripcion-1", catequizandoId: "nuevo-1", codigoCarne: "SGC1:nuevo-1:1", enlaces: [] };

  /** Las respuestas de POST /inscripciones se consumen en orden: el reintento no es igual al primer intento. */
  function montarSecuencial(inscripciones: unknown[], confirmacion: unknown) {
    const llamadas: { ruta: string; cuerpo?: unknown }[] = [];
    const cliente = {
      solicitar: async (_metodo: string, ruta: string, cuerpo?: unknown) => {
        llamadas.push({ ruta, cuerpo });
        if (ruta === "/inscripciones") {
          const respuesta = inscripciones.shift();
          if (respuesta instanceof Error) throw respuesta;
          return respuesta;
        }
        if (ruta === "/ciclos/abierto") return CICLO;
        if (ruta === "/grupos/sugerencias") return SUGERENCIAS;
        if (ruta === "/inscripciones/duplicados/confirmar") return confirmacion;
        throw new Error(`sin respuesta para ${ruta}`);
      },
    };
    render(
      <ProveedorSesion cargar={async () => ({ tipo: "equipo", contexto })} cliente={cliente as never}>
        <NuevaInscripcion />
      </ProveedorSesion>
    );
    const inscribir = () => llamadas.filter((l) => l.ruta === "/inscripciones").map((l) => l.cuerpo as { referenciaDuplicado?: string });
    return { inscribir };
  }

  test("RF-202: tras No, es otro niño el reintento viaja con la referencia confirmada y se inscribe", async () => {
    const { inscribir } = montarSecuencial([duplicado(), exito], { referencia: "ref-1", duplicadoDescartado: true });

    await recorrerHastaInscribir();
    expect(inscribir()[0].referenciaDuplicado).toBeUndefined();
    fireEvent.press(await screen.findByText("No, es otro niño"));
    expect(await screen.findByText("Se canceló el duplicado. Puedes continuar con un perfil nuevo.")).toBeTruthy();

    fireEvent.press(screen.getByText("Inscribir"));

    expect(await screen.findByText("Inscripción completada")).toBeTruthy();
    expect(inscribir()).toHaveLength(2);
    expect(inscribir()[1].referenciaDuplicado).toBe("ref-1");
    expect(screen.queryByText("Sí, es el mismo")).toBeNull();
  });

  test("RF-202: si la respuesta no repite la referencia se usa la que se confirmó", async () => {
    const { inscribir } = montarSecuencial([duplicado(), exito], {});

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("No, es otro niño"));
    fireEvent.press(await screen.findByText("Inscribir"));

    await screen.findByText("Inscripción completada");
    expect(inscribir()[1].referenciaDuplicado).toBe("ref-1");
  });

  test("RF-202: si se cambian los datos del niño la referencia ya no corresponde y no se envía", async () => {
    const { inscribir } = montarSecuencial([duplicado(), exito], { referencia: "ref-1", duplicadoDescartado: true });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("No, es otro niño"));
    for (let i = 0; i < 3; i++) fireEvent.press(await screen.findByText("Atrás"));
    fireEvent.press(await screen.findByText("Llenar niño"));
    fireEvent.press(screen.getByText("Siguiente: Apoderado"));
    fireEvent.press(await screen.findByText("Siguiente: Consentimiento"));
    fireEvent.press(await screen.findByText("Siguiente: Grupo"));
    // Cambiar los datos descarta el grupo elegido: se eligió entre las sugerencias de la edad anterior.
    expect(screen.getByRole("button", { name: "Inscribir" }).props.accessibilityState?.disabled).toBe(true);
    fireEvent.press(await screen.findByText("Elegir grupo"));
    fireEvent.press(await screen.findByText("Inscribir"));

    await screen.findByText("Inscripción completada");
    expect(inscribir()[1].referenciaDuplicado).toBeUndefined();
  });

  test("RF-202: si la referencia venció (fuera_de_alcance) se avisa y el siguiente intento ya no la manda", async () => {
    const vencida = Object.assign(new Error("fuera_de_alcance"), { codigo: "fuera_de_alcance", estado: 403 });
    const { inscribir } = montarSecuencial([duplicado(), vencida, exito], { referencia: "ref-1", duplicadoDescartado: true });

    await recorrerHastaInscribir();
    fireEvent.press(await screen.findByText("No, es otro niño"));
    fireEvent.press(await screen.findByText("Inscribir"));
    expect(await screen.findByText("La confirmación del duplicado venció. Vuelve a intentar la inscripción.")).toBeTruthy();

    fireEvent.press(screen.getByText("Inscribir"));
    await screen.findByText("Inscripción completada");
    expect(inscribir().map((c) => c.referenciaDuplicado)).toEqual([undefined, "ref-1", undefined]);
  });
});
