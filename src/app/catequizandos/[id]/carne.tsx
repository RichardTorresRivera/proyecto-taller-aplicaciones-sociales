import { useLocalSearchParams } from "expo-router";
import { useCallback } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";

import { TarjetaCarne } from "@/components/catequizandos/tarjeta-carne";
import { Aviso, Boton } from "@/components/ui";
import { useCarga } from "@/plataforma/api/usar-carga";
import { useSesion } from "@/plataforma/seguridad/contexto-sesion";
import { colores, espacio, tipografia } from "@/tema";

/** Carné individual (RF-302): el QR `SGC1:<uuid>:<emision>` que se escanea en misa. */
export default function CarneCatequizando({ id: idPropio }: { id?: string }) {
  const { apiCatequizandos } = useSesion();
  const parametros = useLocalSearchParams<{ id?: string }>();
  const id = idPropio ?? parametros?.id ?? "";
  // Sin useCallback, `useCarga` repite la consulta en cada render.
  const cargar = useCallback(() => apiCatequizandos.consultarCarne(id), [apiCatequizandos, id]);
  const { datos: carne, error, cargando, recargar } = useCarga(cargar);

  if (cargando) {
    return (
      <ScrollView contentContainerStyle={estilos.contenido}>
        <Text style={[tipografia.cuerpo, estilos.texto]}>Cargando el carné…</Text>
      </ScrollView>
    );
  }

  if (error || !carne) {
    return (
      <ScrollView contentContainerStyle={estilos.contenido}>
        <Aviso tono="error" mensaje={error ?? "No encontramos el carné."} />
        <Boton etiqueta="Reintentar" variante="secundario" alPresionar={recargar} />
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={estilos.contenido}>
      <TarjetaCarne
        nombres={carne.nombres}
        apellidos={carne.apellidos}
        grupo={carne.grupo}
        emision={carne.emision}
        codigoCarne={carne.codigoCarne}
      />
      <Text style={[tipografia.nota, estilos.nota]}>
        Muestra este código al catequista para registrar la asistencia en misa.
      </Text>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  contenido: { flexGrow: 1, backgroundColor: colores.fondo, padding: espacio.xl, gap: espacio.l },
  texto: { color: colores.textoSuave },
  nota: { color: colores.textoTenue },
});
