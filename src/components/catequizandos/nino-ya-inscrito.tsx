import { StyleSheet, Text } from "react-native";

import { Aviso, Boton } from "@/components/ui";
import { colores, tipografia } from "@/tema";

export type PropiedadesNinoYaInscrito = {
  /** Perfil que el servidor confirmó como el mismo niño; ausente si la respuesta no lo trajo. */
  catequizandoId: string | null;
  alVerCarne: () => void;
  alVerPerfil: () => void;
  alInscribirOtro: () => void;
};

/**
 * Cierre cuando la coordinación confirma que el niño ya existía: no hay inscripción
 * ni enlace nuevos, solo se lleva al carné y al perfil que ya estaban.
 */
export function NinoYaInscrito({ catequizandoId, alVerCarne, alVerPerfil, alInscribirOtro }: PropiedadesNinoYaInscrito) {
  return (
    <>
      <Text style={[tipografia.encabezado, estilos.titulo]}>Este niño ya tiene un perfil registrado</Text>
      <Aviso tono="informativo" mensaje="No se creó una inscripción nueva: se conserva su perfil y su carné." />
      {catequizandoId ? <Boton etiqueta="Ver carné" alPresionar={alVerCarne} /> : null}
      <Boton
        etiqueta={catequizandoId ? "Ver perfil" : "Buscar su perfil"}
        variante={catequizandoId ? "secundario" : "primario"}
        alPresionar={alVerPerfil}
      />
      <Boton etiqueta="Inscribir otro niño" variante="enlace" alPresionar={alInscribirOtro} />
    </>
  );
}

const estilos = StyleSheet.create({
  titulo: { color: colores.primario, fontWeight: "600", fontSize: 24, textAlign: "center" },
});
