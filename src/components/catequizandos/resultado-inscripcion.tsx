import { useState } from "react";
import { StyleSheet, Text } from "react-native";

import { Boton, Tarjeta } from "@/components/ui";
import { EnlaceGenerado } from "@/components/seguridad/enlace-generado";
import type { RespuestaInscripcion } from "@/lib/catequizandos/contratos";
import { confirmarAccion } from "@/plataforma/confirmar-accion";
import { colores, tipografia } from "@/tema";

export type PropiedadesResultadoInscripcion = {
  /** Ausente cuando la inscripción se confirmó como duplicado de un perfil existente. */
  respuesta?: RespuestaInscripcion;
  alVerCarne: () => void;
  alInscribirOtro: () => void;
};

/** Cierre de la inscripción: el carné y los enlaces de la familia, que el servidor no vuelve a mostrar. */
export function ResultadoInscripcion({ respuesta, alVerCarne, alInscribirOtro }: PropiedadesResultadoInscripcion) {
  // El servidor solo devuelve el enlace de una cuenta de familia recién creada.
  const enlaces = (respuesta?.enlaces ?? []).filter((enlace) => Boolean(enlace.url));
  const [guardados, setGuardados] = useState<ReadonlySet<string>>(new Set());
  // Solo "Copiar" con éxito o "Ya lo guardé" cuentan: abrir Compartir no dice si el mensaje salió.
  const marcarGuardado = (apoderadoId: string) => setGuardados((actuales) => new Set(actuales).add(apoderadoId));
  const sinGuardar = enlaces.some((enlace) => !guardados.has(enlace.apoderadoId));

  const inscribirOtro = () => {
    if (!sinGuardar) {
      alInscribirOtro();
      return;
    }
    confirmarAccion({
      titulo: "¿Ya guardaste el enlace de la familia?",
      mensaje: "Se perderá: el servidor no lo vuelve a mostrar.",
      etiquetaConfirmar: "Sí, ya lo guardé",
      alConfirmar: alInscribirOtro,
    });
  };

  return (
    <>
      <Text style={[tipografia.encabezado, estilos.titulo]}>Inscripción completada</Text>
      {respuesta ? (
        <Tarjeta>
          <Text style={[tipografia.cuerpoFuerte, estilos.texto]}>{respuesta.catequizandoId}</Text>
          <Text style={[tipografia.cuerpo, estilos.texto]}>Código del carné: {respuesta.codigoCarne}</Text>
        </Tarjeta>
      ) : null}
      {enlaces.map((enlace, indice) => (
        <EnlaceGenerado
          key={enlace.apoderadoId}
          url={enlace.url}
          guardado={guardados.has(enlace.apoderadoId)}
          alGuardar={() => marcarGuardado(enlace.apoderadoId)}
          alCerrar={() => marcarGuardado(enlace.apoderadoId)}
          titulo={enlaces.length > 1 ? `Enlace de la familia ${indice + 1}` : "Enlace de la familia"}
        />
      ))}
      <Boton etiqueta="Ver carné" alPresionar={alVerCarne} />
      <Boton etiqueta="Inscribir otro niño" variante="secundario" alPresionar={inscribirOtro} />
    </>
  );
}

const estilos = StyleSheet.create({
  titulo: { color: colores.primario, fontWeight: "600", fontSize: 24, textAlign: "center" },
  texto: { color: colores.textoSuave },
});
