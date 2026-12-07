import { StyleSheet, Text } from "react-native";

import { Boton, Tarjeta } from "@/components/ui";
import { EnlaceGenerado } from "@/components/seguridad/enlace-generado";
import type { RespuestaInscripcion } from "@/lib/catequizandos/contratos";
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
          titulo={enlaces.length > 1 ? `Enlace de la familia ${indice + 1}` : "Enlace de la familia"}
        />
      ))}
      <Boton etiqueta="Ver carné" alPresionar={alVerCarne} />
      <Boton etiqueta="Inscribir otro niño" variante="secundario" alPresionar={alInscribirOtro} />
    </>
  );
}

const estilos = StyleSheet.create({
  titulo: { color: colores.primario, fontWeight: "600", fontSize: 24, textAlign: "center" },
  texto: { color: colores.textoSuave },
});
