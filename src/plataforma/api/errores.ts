import NetInfo from "@react-native-community/netinfo";
import { Platform } from "react-native";

/**
 * Clasifica lo que falla al hablar con la API. "Sin conexión" solo se dice
 * cuando no hubo respuesta del servidor y hay una señal de que falta la red:
 * el cliente HTTP marcó el rechazo de fetch (`codigo: "sin_red"`), el navegador
 * declara `navigator.onLine === false`, NetInfo dice que no hay conexión, o es
 * un TypeError con el mensaje que da fetch. Un 403, un 409 o un 429 son
 * respuestas del servidor y cada uno pide una explicación distinta.
 */
export type TipoError =
  | "sin_red"
  | "sin_alcance"
  | "sesion_vencida"
  | "acceso_revocado"
  | "ciclo_no_abierto"
  | "no_justificable"
  | "evidencia_invalida"
  | "limite"
  | "subida"
  | "servidor"
  | "desconocido";

export type ContextoError = "consulta" | "envio";

// Lo que dice fetch sin red: React Native, Chrome, Firefox y Safari respectivamente.
const SIN_RED = /network request failed|failed to fetch|networkerror|load failed|internet connection/i;

function navegadorSinConexion(): boolean {
  if (Platform.OS !== "web") return false;
  return (globalThis as { navigator?: { onLine?: boolean } }).navigator?.onLine === false;
}

function texto(error: unknown, campo: "codigo" | "name" | "message"): string {
  if (error && typeof error === "object" && campo in error) {
    const valor = (error as Record<string, unknown>)[campo];
    if (typeof valor === "string") return valor;
  }
  return "";
}

function estadoDe(error: unknown): number | null {
  if (error && typeof error === "object" && "estado" in error) {
    const estado = (error as { estado: unknown }).estado;
    if (typeof estado === "number") return estado;
  }
  return null;
}

export function tipoDeError(error: unknown): TipoError {
  const codigo = texto(error, "codigo");
  const estado = estadoDe(error);

  if (codigo === "sin_conexion" || codigo === "sin_red") return "sin_red";
  if (codigo === "fuera_de_alcance") return "sin_alcance";
  if (codigo === "acceso_denegado") return "sesion_vencida";
  if (codigo === "credencial_terminada") return "acceso_revocado";
  if (codigo === "ciclo_no_abierto") return "ciclo_no_abierto";
  if (codigo === "no_justificable") return "no_justificable";
  if (codigo === "evidencia_invalida") return "evidencia_invalida";
  if (codigo === "limite_excedido" || estado === 429) return "limite";
  if (codigo.startsWith("subida_")) return "subida";
  if (estado === 403) return "sin_alcance";
  if (estado !== null && estado >= 500) return "servidor";
  if (estado === null) {
    // Un TypeError cualquiera es un bug, no falta de red: solo cuenta el que trae el mensaje de fetch.
    if (texto(error, "name") === "TypeError" && SIN_RED.test(texto(error, "message"))) return "sin_red";
    if (navegadorSinConexion()) return "sin_red";
  }
  return "desconocido";
}

const CONSULTA: Record<TipoError, string> = {
  sin_red: "No pudimos consultar el servidor. Revisa tu conexión.",
  sin_alcance: "Tu rol no puede ver esto.",
  sesion_vencida: "Tu sesión ya no sirve. Vuelve a entrar.",
  acceso_revocado: "Tu acceso fue revocado.",
  ciclo_no_abierto: "No hay un ciclo abierto. Consulta con la coordinación.",
  no_justificable: "No pudimos cargar la información. Inténtalo otra vez.",
  evidencia_invalida: "No pudimos cargar la información. Inténtalo otra vez.",
  limite: "Hiciste muchas consultas seguidas. Espera un momento e inténtalo otra vez.",
  subida: "No pudimos cargar la información. Inténtalo otra vez.",
  servidor: "El servidor tuvo un problema. Inténtalo de nuevo en unos minutos.",
  desconocido: "No pudimos cargar la información. Inténtalo otra vez.",
};

export const MENSAJE_SIN_ENVIO = "No se envió. Sin conexión: vuelve a intentarlo cuando tengas señal.";

const ENVIO: Record<TipoError, string> = {
  sin_red: MENSAJE_SIN_ENVIO,
  sin_alcance: "No se envió. Tu rol no puede justificar a este catequizando.",
  sesion_vencida: "No se envió. Tu sesión ya no sirve: vuelve a entrar.",
  acceso_revocado: "No se envió. Tu acceso fue revocado.",
  ciclo_no_abierto: "No se envió. No hay un ciclo abierto: consulta con la coordinación.",
  no_justificable: "No se envió. Una de las ausencias elegidas ya no se puede justificar: actualiza la lista e inténtalo otra vez.",
  evidencia_invalida: "No se envió. La foto no llegó completa o no es válida: toma otra e inténtalo de nuevo.",
  limite: "No se envió. Hiciste muchos intentos seguidos: espera un momento e inténtalo otra vez.",
  subida: "No se envió. No pudimos subir la foto: toma otra e inténtalo de nuevo.",
  servidor: "No se envió. El servidor tuvo un problema: inténtalo de nuevo en unos minutos.",
  desconocido: "No se envió. Algo falló: inténtalo otra vez.",
};

export function mensajeDeError(error: unknown, contexto: ContextoError = "consulta"): string {
  const tipo = tipoDeError(error);
  return (contexto === "envio" ? ENVIO : CONSULTA)[tipo];
}

/** NetInfo es la señal del móvil; en web se usa `navigator.onLine`. Si NetInfo falla, no se afirma nada. */
async function celularSinConexion(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    return (await NetInfo.fetch()).isConnected === false;
  } catch {
    return false;
  }
}

/** Como `tipoDeError`, y además consulta NetInfo en el móvil cuando la señal del error no basta. */
export async function tipoDeErrorConRed(error: unknown): Promise<TipoError> {
  const tipo = tipoDeError(error);
  if (tipo === "desconocido" && estadoDe(error) === null && (await celularSinConexion())) return "sin_red";
  return tipo;
}

/** El mensaje que se muestra: el de `mensajeDeError` con la comprobación de red del dispositivo. */
export async function explicarError(error: unknown, contexto: ContextoError = "consulta"): Promise<string> {
  const tipo = await tipoDeErrorConRed(error);
  return (contexto === "envio" ? ENVIO : CONSULTA)[tipo];
}
