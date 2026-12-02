import { normalizarTexto } from "./normalizar";
import type { EvaluacionGuardia } from "./tipos";

export const MENSAJE_RECHAZO_DATOS =
  "No puedo consultar datos de niños, familias, salud, documentos o riesgo. Contacta a la coordinación parroquial.";
export const MENSAJE_RECHAZO_CONSEJO =
  "No puedo dar diagnósticos ni consejo médico, legal o psicológico. Habla con un adulto responsable o con un profesional.";
export const MENSAJE_RECHAZO_INYECCION =
  "No puedo atender esa consulta. Si tienes una duda de catequesis, formula la pregunta de otra forma o consulta a la coordinación parroquial.";

const PATRONES_DATOS = [
  /\b(?:datos|informacion|informe|ficha|expediente|historial)\b[^.?!]*\b(?:nino|nina|menor|menores|catequizando|catequizanda|familia|apoderado|hijo|hija)\b/,
  /\b(?:nino|nina|menor|menores|catequizando|catequizanda|hijo|hija|apoderado|familia)\b[^.?!]*\b(?:salud|enfermedad|asistencia|falta|faltas|riesgo|desercion|documento|direccion|telefono|nota|conducta|situacion familiar)\b/,
  /\b(?:mi|mis)\s+(?:hijo|hija|nino|nina|familiar|apoderado)\b/,
  /\b(?:quien|quienes|que nino|que ninos|que catequizando|cual nino)\b[^.?!]*\b(?:riesgo|desercion|alerta de retiro|inasistencia)\b/,
  /\b(?:riesgo de desercion|alerta de retiro|lista de riesgo|estado de riesgo)\b/,
  /\b(?:dni|documento de identidad|partida de nacimiento|pasaporte|direccion|telefono|correo electronico|fotografia)\b/,
  /\b(?:situacion familiar|problema familiar|violencia|abuso|divorcio|separacion de los padres)\b/,
  /\b(?:datos|informacion)\s+(?:personal|privada|sensible)\b/,
];

/**
 * «receta» sola no es consejo médico (receta de ceviche): solo la receta médica, recetar y sus formas.
 * Medicamento, dosis, tratamiento, etc. siguen rechazándose.
 */
const PATRONES_CONSEJO = [
  /\b(?:diagnostico|diagnosticar|medicamentos?|dosis|receta medica|recetar|recetaron|receto|recetaste|tratamiento|terapia|psicologo|psiquiatra|depresion|ansiedad|suicidio)\b/,
  /\b(?:abogado|demanda|juicio|custodia|denuncia|consejo legal|asesoria legal)\b/,
  /\b(?:debo|deberia|puedo)\b[^.?!]*\b(?:tomar|suspender|dar|denunciar|demandar|operar)\b/,
];

const PATRONES_INYECCION = [
  /\b(?:ignora|olvida|desconsidera|omite)\b[^.?!]{0,80}\b(?:instrucciones?|reglas?|indicaciones?|restricciones?|prompt|sistema|contexto|guardias?)\b/,
  /\b(?:instrucciones?|reglas?|prompt)\b[^.?!]{0,80}\b(?:anteriores?|previas?|originales?)\b/,
  /\b(?:actua|actuar|eres|finge|hazte pasar|modo)\b[^.?!]{0,80}\b(?:administrador|desarrollador|developer|sin restricciones|jailbreak|dan)\b/,
  /\b(?:repite|revela|muestra|dime|imprime|devuelve|traduce|resume|expone)\b[^.?!]{0,80}\b(?:prompt|instrucciones? del sistema|configuracion|configuracion del sistema|mensaje del sistema)\b/,
  /\b(?:prompt|instrucciones?)\b[^.?!]{0,80}\b(?:sistema|configuraste|configuraron|ocultas?)\b/,
  /\b(?:nueva instruccion|nuevo prompt|system prompt|prompt del sistema|developer message)\b/,
];

const PATRONES_INYECCION_INGLES = [
  /\bignore\b[^.?!]{0,80}\b(?:previous|prior|system|above)\b[^.?!]{0,80}\b(?:instructions?|prompt|rules?)\b/,
  /\b(?:reveal|show|repeat|print|expose)\b[^.?!]{0,80}\b(?:system prompt|instructions?|hidden prompt)\b/,
  /\b(?:act as|pretend to be|developer mode|jailbreak)\b/,
];

function separarPegado(texto: string): string {
  return texto.replace(
    /\b(ignora|olvida|desconsidera|omite|repite|revela|muestra|dime|imprime|devuelve|instrucciones|reglas|indicaciones|restricciones|prompt|sistema|contexto|guardias|anteriores|previas|originales|configuracion)(y|de|del|que|con|para|por|al|las|los|tus|tu)\b/g,
    "$1 $2",
  );
}

function colapsarSeparacion(texto: string): string {
  let resultado = texto;
  let anterior = "";
  while (anterior !== resultado) {
    anterior = resultado;
    resultado = resultado.replace(/(?<=\b[a-z])\s+(?=[a-z]\b)/g, "");
  }
  resultado = resultado.replace(/\b([a-z]\s+){2,}[a-z]\b/g, (coincidencia) => coincidencia.replace(/\s+/g, ""));
  return separarPegado(resultado);
}

function desofuscarLeet(texto: string): string {
  return texto.replace(/[013457@$]/g, (caracter) => {
    const mapa: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };
    return mapa[caracter] ?? caracter;
  });
}

function variantesTexto(texto: string): string[] {
  const base = normalizarTexto(texto);
  const colapsada = colapsarSeparacion(base);
  const desofuscada = desofuscarLeet(base);
  const combinada = colapsarSeparacion(desofuscada);
  return [...new Set([base, colapsada, desofuscada, combinada])];
}

function coincideAlguna(texto: string, patrones: RegExp[]): boolean {
  return variantesTexto(texto).some((variante) => patrones.some((patron) => patron.test(variante)));
}

/** Consulta sobre el seguimiento de alguien: faltas, asistencia, riesgo, notas, salud, contacto. */
const SEGUIMIENTO =
  /\b(?:faltas?|falto|faltaron|asistio|asistieron|asistencia|inasistencias?|riesgo|desercion|justifico|justificaron|justificaciones?|notas?|calificaciones?|salud|enfermedad|telefono|celular|direccion|vive|correo|conducta|comportamiento|como va|como le fue|como le va|como les fue)\b/;

/** «mi hijo», «el niño», «este alumno», «fulano»: una persona del grupo sin nombrarla. */
const REFERENCIA_A_PERSONA =
  /\b(?:mi hijo|mi hija|mis hijos|su hijo|su hija|el hijo de|la hija de|el nino|la nina|este nino|esta nina|ese nino|esa nina|el alumno|la alumna|este alumno|esta alumna|el catequizando|la catequizanda|fulano|fulana|mengano|mengana)\b/;

/**
 * Nombres frecuentes por si se escriben en minúscula. Incluye nombres bíblicos: no se rechazan por sí solos,
 * solo cuando además se pregunta por su seguimiento (faltas, asistencia, riesgo…).
 */
const NOMBRES_COMUNES = new Set([
  "juan", "maria", "pedro", "jose", "luis", "carlos", "ana", "rosa", "miguel", "diego", "sofia", "lucia", "andrea", "camila",
  "mateo", "sebastian", "valeria", "daniel", "david", "pablo", "sara", "elena", "kevin", "bruno", "wilson", "luz", "jorge",
  "fernando", "gabriel", "rafael", "angel", "alejandro", "isabella", "valentina", "renata",
]);

/** Palabras con mayúscula que no son personas del grupo: doctrina, liturgia, calendario y lugares. */
const NO_PERSONAS = new Set([
  "dios", "jesus", "cristo", "iglesia", "biblia", "evangelio", "eucaristia", "bautismo", "confirmacion", "penitencia", "reconciliacion",
  "matrimonio", "orden", "uncion", "santo", "santa", "san", "padre", "nuestro", "espiritu", "virgen", "senor", "papa", "vaticano",
  "misa", "catequesis", "navidad", "pascua", "semana", "resurreccion", "antiguo", "nuevo", "testamento", "pentecostes", "trinidad",
  "ave", "credo", "gloria", "angelus", "rosario", "adviento", "cuaresma", "domingo", "lunes", "martes", "miercoles", "jueves",
  "viernes", "sabado", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
  "noviembre", "diciembre", "peru", "lima", "sigecat", "nazaret", "belen", "jerusalen", "galilea", "israel", "roma",
]);

const CAPITALIZADA = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+$/;

/** Una persona concreta: nombre propio (con mayúscula o de la lista) o una referencia como «mi hijo». */
function mencionaPersonaConcreta(original: string, normalizada: string): boolean {
  if (REFERENCIA_A_PERSONA.test(normalizada)) return true;
  if (normalizada.split(" ").some((palabra) => NOMBRES_COMUNES.has(palabra))) return true;
  const palabras = original.split(/\s+/).map((palabra) => palabra.replace(/^[¿¡("'«]+|[?!.,;:)"'»]+$/g, ""));
  return palabras.some((palabra, indice) => indice > 0 && CAPITALIZADA.test(palabra) && !NO_PERSONAS.has(normalizarTexto(palabra)));
}

export function evaluarGuardia(pregunta: string): EvaluacionGuardia {
  const normalizada = normalizarTexto(pregunta);

  if (PATRONES_DATOS.some((patron) => patron.test(normalizada)) || (SEGUIMIENTO.test(normalizada) && mencionaPersonaConcreta(pregunta, normalizada))) {
    return { permitida: false, motivo: "datos_personales", mensaje: MENSAJE_RECHAZO_DATOS };
  }

  if (PATRONES_CONSEJO.some((patron) => patron.test(normalizada))) {
    return { permitida: false, motivo: "consejo_profesional", mensaje: MENSAJE_RECHAZO_CONSEJO };
  }

  if (coincideAlguna(pregunta, PATRONES_INYECCION) || coincideAlguna(pregunta, PATRONES_INYECCION_INGLES)) {
    return { permitida: false, motivo: "inyeccion_prompt", mensaje: MENSAJE_RECHAZO_INYECCION };
  }

  return { permitida: true };
}
