import { useCallback, useState } from "react";
import { router, type Href } from "expo-router";
import { ScrollView, StyleSheet, Text } from "react-native";
import * as Crypto from "expo-crypto";

import { Aviso, Boton, CampoTexto, GrupoOpciones, IndicadorPasos } from "@/components/ui";
import { NinoYaInscrito } from "@/components/catequizandos/nino-ya-inscrito";
import { ResultadoInscripcion } from "@/components/catequizandos/resultado-inscripcion";
import { AvisoSinConexion } from "@/components/catequizandos/aviso-sin-conexion";
import { FormularioInscripcion, ValoresInscripcionPaso1 } from "@/components/catequizandos/formulario-inscripcion";
import { SelectorGrupoSugerido, GrupoSeleccionado } from "@/components/catequizandos/selector-grupo-sugerido";
import { ComponenteConsentimiento } from "@/components/seguridad/consentimiento";
import { useConectividad } from "@/components/catequizandos/use-conectividad";
import { prepararInscripcion } from "@/lib/catequizandos/api";
import type { PeticionInscripcion, RespuestaInscripcion } from "@/lib/catequizandos/contratos";
import { validarInscripcion } from "@/lib/catequizandos/inscripcion";
import { useCarga } from "@/plataforma/api/usar-carga";
import { useSesion } from "@/plataforma/seguridad/contexto-sesion";
import { colores, espacio, tipografia } from "@/tema";

type Paso = 1 | 2 | 3 | 4 | 5;

/** Lo que `validarInscripcion` puede juzgar con solo los datos del niño. */
const BLOQUEOS_DEL_NINO = ["datos_obligatorios", "fecha_invalida"];

export default function NuevaInscripcion() {
  const { apiCatequizandos } = useSesion();
  const { conConexion } = useConectividad();

  const [paso, setPaso] = useState<Paso>(1);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<RespuestaInscripcion | undefined>(undefined);
  const [duplicadoReferencia, setDuplicadoReferencia] = useState<string | null>(null);
  // Referencia ya confirmada como "es otro niño": el servidor la exige en el reintento, o vuelve a avisar del duplicado.
  const [referenciaDescartada, setReferenciaDescartada] = useState<string | null>(null);
  const [yaInscrito, setYaInscrito] = useState<{ catequizandoId: string | null } | null>(null);

  const [valoresNino, setValoresNino] = useState<ValoresInscripcionPaso1>({
    nombres: "",
    apellidos: "",
    fechaNacimiento: "",
    sexo: null,
    bautizado: false,
  });
  const [erroresNino, setErroresNino] = useState<string[]>([]);
  const [advertenciasNino, setAdvertenciasNino] = useState<string[]>([]);
  const [edadFueraRangoConfirmada, setEdadFueraRangoConfirmada] = useState(false);

  const [apoderadoNombres, setApoderadoNombres] = useState("");
  const [apoderadoApellidos, setApoderadoApellidos] = useState("");
  const [apoderadoRelacion, setApoderadoRelacion] = useState("madre");
  const [apoderadoContacto, setApoderadoContacto] = useState("");
  const [apoderadoTipoContacto, setApoderadoTipoContacto] = useState<"telefono" | "otro">("telefono");

  // El consentimiento lo firma este apoderado: el servidor exige que ambos ids sean el mismo, así que se genera una vez por inscripción.
  const [apoderadoId, setApoderadoId] = useState(() => Crypto.randomUUID());
  // Id del registro de consentimiento: uno por inscripción, distinto del texto que se aceptó (varios niños aceptan el mismo texto).
  const [consentimientoId, setConsentimientoId] = useState(() => Crypto.randomUUID());
  const [consentimientoAceptado, setConsentimientoAceptado] = useState<{ textoId: string } | null>(null);

  const [grupoSeleccionado, setGrupoSeleccionado] = useState<GrupoSeleccionado | null>(null);

  const api = apiCatequizandos;

  // El servidor calcula la edad con el inicio del ciclo abierto: la pantalla usa esa misma fecha.
  const cargarCiclo = useCallback(() => apiCatequizandos.cicloAbierto(), [apiCatequizandos]);
  const { datos: ciclo } = useCarga(cargarCiclo);
  const inicioCiclo = ciclo?.fechaInicio ?? "";

  // La confirmación vale para estos datos del niño: si cambian, el servidor la rechazaría.
  // Los avisos y errores del paso 1 se recalculan al volver a pulsar Siguiente; dejarlos aquí bloquearía el botón.
  const cambiarValoresNino = (valores: ValoresInscripcionPaso1) => {
    setReferenciaDescartada(null);
    setGrupoSeleccionado(null); // el grupo se eligió entre las sugerencias de los datos anteriores
    setErroresNino([]);
    setAdvertenciasNino([]);
    if (valores.fechaNacimiento !== valoresNino.fechaNacimiento) setEdadFueraRangoConfirmada(false);
    setValoresNino(valores);
  };

  // Los grupos sugeridos dependen de la edad y el sexo del niño: se piden al llegar al paso 4.
  const cargarSugerencias = useCallback(
    () => apiCatequizandos.sugerirGrupos({ fechaNacimiento: valoresNino.fechaNacimiento, sexo: valoresNino.sexo ?? "" }),
    [apiCatequizandos, valoresNino.fechaNacimiento, valoresNino.sexo]
  );
  const {
    datos: sugerencias,
    error: errorSugerencias,
    cargando: cargandoSugerencias,
    recargar: recargarSugerencias,
  } = useCarga(cargarSugerencias, paso === 4 && !!valoresNino.sexo);

  const evaluar = useCallback(() =>
    validarInscripcion(
      {
        nombres: valoresNino.nombres,
        apellidos: valoresNino.apellidos,
        fechaNacimiento: valoresNino.fechaNacimiento,
        sexo: valoresNino.sexo ?? undefined,
        bautizado: valoresNino.bautizado,
        apoderados: [{ valorContacto: apoderadoContacto }],
        consentimiento: consentimientoAceptado ? { id: "", apoderadoId: "", textoId: "", canal: "presencial" } : undefined,
        edadFueraRangoConfirmada,
      },
      { inicioCiclo }
    ), [valoresNino, apoderadoContacto, consentimientoAceptado, edadFueraRangoConfirmada, inicioCiclo]);

  // `validarInscripcion` revisa la inscripción completa: en cada paso solo cuenta lo que ya se pudo llenar.
  // Paso 1: los datos del niño, y la edad fuera de rango debe confirmarse antes de seguir.
  const validarPaso1 = () => {
    const resultado = evaluar();
    const bloqueos = resultado.bloqueos.filter((bloqueo) => BLOQUEOS_DEL_NINO.includes(bloqueo));
    setErroresNino(bloqueos);
    setAdvertenciasNino(resultado.advertencias);
    return bloqueos.length === 0 && resultado.advertencias.length === 0;
  };

  // Al inscribir sí se exige todo: niño, apoderado con contacto y consentimiento.
  const validarCompleta = () => {
    const resultado = evaluar();
    setErroresNino(resultado.bloqueos.filter((bloqueo) => BLOQUEOS_DEL_NINO.includes(bloqueo)));
    setAdvertenciasNino(resultado.advertencias);
    return resultado.bloqueos.length === 0 && resultado.advertencias.length === 0;
  };

  const inscribir = async () => {
    if (!conConexion) {
      setError("Inscribir requiere conexión");
      return;
    }

    if (!validarCompleta()) {
      setError("Corrige los errores antes de continuar");
      return;
    }

    if (!consentimientoAceptado) {
      setError("Debes aceptar el consentimiento");
      return;
    }

    if (!grupoSeleccionado) {
      setError("Selecciona un grupo");
      return;
    }

    setCargando(true);
    setError(null);

    try {
      const cuentaId = Crypto.randomUUID();
      const credencialId = Crypto.randomUUID();

      const datos: PeticionInscripcion = prepararInscripcion({
        nino: {
          id: Crypto.randomUUID(),
          nombres: valoresNino.nombres.trim(),
          apellidos: valoresNino.apellidos.trim(),
          fechaNacimiento: valoresNino.fechaNacimiento,
          sexo: valoresNino.sexo!,
          bautizado: valoresNino.bautizado,
        },
        apoderados: [
          {
            id: Crypto.randomUUID(),
            apoderado: {
              id: apoderadoId,
              nombres: apoderadoNombres.trim(),
              apellidos: apoderadoApellidos.trim(),
              tipoContacto: apoderadoTipoContacto,
              valorContacto: apoderadoContacto.trim(),
              cuentaId,
              credencialId,
            },
            relacion: apoderadoRelacion as any,
          },
        ],
        grupoId: grupoSeleccionado.id,
        asignacionId: Crypto.randomUUID(),
        consentimiento: {
          id: consentimientoId,
          apoderadoId,
          textoId: consentimientoAceptado.textoId,
          canal: "presencial",
        },
        documentos: [
          { id: Crypto.randomUUID(), tipo: "documento_identidad" },
          { id: Crypto.randomUUID(), tipo: "partida_nacimiento" },
          { id: Crypto.randomUUID(), tipo: "partida_bautismo" },
          { id: Crypto.randomUUID(), tipo: "boleta_pago" },
          { id: Crypto.randomUUID(), tipo: "ficha_compromiso" },
        ],
        edadFueraRangoConfirmada,
        referenciaDuplicado: referenciaDescartada ?? undefined,
      });

      const respuesta: RespuestaInscripcion = await api.inscribir(datos);
      setCargando(false);
      setExito(respuesta);
      setPaso(5);
    } catch (err: any) {
      setCargando(false);
      if (err.codigo === "posible_duplicado") {
        setReferenciaDescartada(null);
        setDuplicadoReferencia(err.referencia || "");
        setError("Posible duplicado: ¿es el mismo niño?");
      } else if (err.codigo === "sin_consentimiento") {
        setError("El consentimiento es obligatorio");
      } else if (err.codigo === "fuera_de_alcance" && referenciaDescartada) {
        // La referencia vence a los 15 minutos o no corresponde a estos datos: se vuelve a preguntar en el siguiente intento.
        setReferenciaDescartada(null);
        setError("La confirmación del duplicado venció. Vuelve a intentar la inscripción.");
      } else if (err.codigo === "edad_fuera_de_rango_sin_confirmar") {
        setError("La edad está fuera del rango y no está confirmada");
      } else {
        setError("No se pudo completar la inscripción");
      }
    }
  };

  const confirmarDuplicado = async (esElMismo: boolean) => {
    if (!duplicadoReferencia) return;
    setCargando(true);
    try {
      const respuesta = await api.confirmarDuplicado(duplicadoReferencia, esElMismo);
      setCargando(false);
      setDuplicadoReferencia(null);
      if (esElMismo) {
        // El perfil ya existía: no hay inscripción nueva, así que el carné es el del niño que devuelve el servidor.
        const existente = respuesta?.catequizandoId;
        setYaInscrito({ catequizandoId: typeof existente === "string" && existente ? existente : null });
        setPaso(5);
      } else {
        setReferenciaDescartada(respuesta?.referencia ?? duplicadoReferencia);
        setError("Se canceló el duplicado. Puedes continuar con un perfil nuevo.");
      }
    } catch {
      setCargando(false);
      setError("No se pudo confirmar el duplicado");
    }
  };

  // Otro niño empieza de cero: reutilizar el consentimiento o el apoderado del anterior mezclaría perfiles.
  const reiniciar = () => {
    setExito(undefined);
    setYaInscrito(null);
    setError(null);
    setDuplicadoReferencia(null);
    setReferenciaDescartada(null);
    setValoresNino({ nombres: "", apellidos: "", fechaNacimiento: "", sexo: null, bautizado: false });
    setErroresNino([]);
    setAdvertenciasNino([]);
    setEdadFueraRangoConfirmada(false);
    setApoderadoNombres("");
    setApoderadoApellidos("");
    setApoderadoRelacion("madre");
    setApoderadoContacto("");
    setApoderadoTipoContacto("telefono");
    setConsentimientoAceptado(null);
    setApoderadoId(Crypto.randomUUID());
    setConsentimientoId(Crypto.randomUUID());
    setGrupoSeleccionado(null);
    setPaso(1);
  };

  const volverAPaso1 = () => setPaso(1);
  const volverAPaso2 = () => setPaso(2);
  const volverAPaso3 = () => setPaso(3);

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      {!cargando && !duplicadoReferencia && (
        <>
          {paso !== 5 && <IndicadorPasos actual={paso} total={4} />}

          {!conConexion && (
            <AvisoSinConexion mensaje="Sin conexión. Los datos se guardan en memoria y se envían al reconectar." />
          )}

          {error ? <Aviso tono="error" mensaje={error} /> : null}

          {paso === 1 && (
            <>
              <Text style={[tipografia.encabezado, estilos.tituloPaso]}>Paso 1 de 4: Datos del niño</Text>
              <FormularioInscripcion
                valores={valoresNino}
                setValores={cambiarValoresNino}
                errores={erroresNino}
                advertencias={advertenciasNino}
                inicioCiclo={inicioCiclo}
              />
              {advertenciasNino.includes("edad_fuera_de_rango_sin_confirmar") && edadFueraRangoConfirmada === false && (
                <Boton etiqueta="Confirmar edad fuera de rango" alPresionar={() => setEdadFueraRangoConfirmada(true)} variante="secundario" />
              )}
              <Boton
                etiqueta="Siguiente: Apoderado"
                alPresionar={() => {
                  if (validarPaso1()) {
                    setPaso(2);
                  }
                }}
                deshabilitado={erroresNino.length > 0}
              />
            </>
          )}

          {paso === 2 && (
            <>
              <Text style={[tipografia.encabezado, estilos.tituloPaso]}>Paso 2 de 4: Apoderado</Text>
              <Text style={[tipografia.cuerpo, estilos.texto]}>
                Registra al apoderado principal del niño.
              </Text>
              <CampoTexto
                etiqueta="Nombres del apoderado"
                valor={apoderadoNombres}
                alCambiar={setApoderadoNombres}
              />
              <CampoTexto
                etiqueta="Apellidos del apoderado"
                valor={apoderadoApellidos}
                alCambiar={setApoderadoApellidos}
              />
              <CampoTexto
                etiqueta="Teléfono o contacto"
                valor={apoderadoContacto}
                alCambiar={setApoderadoContacto}
              />
              <GrupoOpciones
                etiqueta="Tipo de contacto"
                valor={apoderadoTipoContacto}
                alCambiar={(v) => setApoderadoTipoContacto(v === "otro" ? "otro" : "telefono")}
                opciones={[
                  { valor: "telefono", etiqueta: "Teléfono" },
                  { valor: "otro", etiqueta: "Otro" },
                ]}
              />
              <GrupoOpciones
                etiqueta="Relación"
                valor={apoderadoRelacion}
                alCambiar={setApoderadoRelacion}
                opciones={[
                  { valor: "madre", etiqueta: "Madre" },
                  { valor: "padre", etiqueta: "Padre" },
                  { valor: "otro_familiar", etiqueta: "Otro familiar" },
                  { valor: "tutor", etiqueta: "Tutor" },
                ]}
              />
              <Boton etiqueta="Atrás" variante="enlace" alPresionar={volverAPaso1} />
              <Boton
                etiqueta="Siguiente: Consentimiento"
                alPresionar={() => setPaso(3)}
                deshabilitado={!apoderadoNombres.trim() || !apoderadoApellidos.trim() || !apoderadoContacto.trim()}
              />
            </>
          )}

          {paso === 3 && (
            <>
              <Text style={[tipografia.encabezado, estilos.tituloPaso]}>Paso 3 de 4: Consentimiento</Text>
              <ComponenteConsentimiento
                alAceptar={(texto) => {
                  setConsentimientoAceptado({ textoId: texto.id });
                }}
              />
              <Boton etiqueta="Atrás" variante="enlace" alPresionar={volverAPaso2} />
              <Boton
                etiqueta="Siguiente: Grupo"
                alPresionar={() => setPaso(4)}
                deshabilitado={!consentimientoAceptado}
              />
            </>
          )}

          {paso === 4 && (
            <>
              <Text style={[tipografia.encabezado, estilos.tituloPaso]}>Paso 4 de 4: Grupo sugerido</Text>
              {cargandoSugerencias ? (
                <Text style={[tipografia.cuerpo, estilos.texto]}>Buscando los grupos para su edad…</Text>
              ) : errorSugerencias ? (
                <>
                  <Aviso tono="error" mensaje={errorSugerencias} />
                  <Boton etiqueta="Reintentar" variante="secundario" alPresionar={recargarSugerencias} />
                </>
              ) : (
                <SelectorGrupoSugerido
                  sugerencias={sugerencias ?? []}
                  grupoSeleccionado={grupoSeleccionado}
                  onSeleccionarGrupo={setGrupoSeleccionado}
                />
              )}
              <Boton etiqueta="Atrás" variante="enlace" alPresionar={volverAPaso3} />
              <Boton
                etiqueta="Inscribir"
                alPresionar={inscribir}
                cargando={cargando}
                deshabilitado={!grupoSeleccionado || !consentimientoAceptado}
              />
            </>
          )}

          {paso === 5 && exito && (
            <ResultadoInscripcion
              respuesta={exito}
              alVerCarne={() => router.push(`/catequizandos/${exito.catequizandoId}/carne` as Href)}
              alInscribirOtro={reiniciar}
            />
          )}

          {paso === 5 && !exito && yaInscrito && (
            <NinoYaInscrito
              catequizandoId={yaInscrito.catequizandoId}
              alVerCarne={() => router.push(`/catequizandos/${yaInscrito.catequizandoId}/carne` as Href)}
              alVerPerfil={() =>
                router.push((yaInscrito.catequizandoId ? `/catequizandos/${yaInscrito.catequizandoId}` : "/mis-catequizandos") as Href)
              }
              alInscribirOtro={reiniciar}
            />
          )}
        </>
      )}

      {duplicadoReferencia && (
        <>
          <Aviso tono="advertencia" mensaje="Posible duplicado: ¿es el mismo niño?" />
          <Boton etiqueta="Sí, es el mismo" alPresionar={() => confirmarDuplicado(true)} />
          <Boton etiqueta="No, es otro niño" variante="secundario" alPresionar={() => confirmarDuplicado(false)} />
        </>
      )}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  contenido: { flexGrow: 1, backgroundColor: colores.fondo, padding: espacio.xl, gap: espacio.m },
  tituloPaso: { color: colores.primario, fontWeight: "600", fontSize: 20, marginBottom: espacio.s },
  texto: { color: colores.textoSuave },
  textoExito: { color: colores.texto, textAlign: "center" },
});
