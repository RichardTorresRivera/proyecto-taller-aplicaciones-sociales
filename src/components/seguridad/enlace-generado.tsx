import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";

import { Boton, Tarjeta } from "@/components/ui";
import { colores, espacio, tipografia } from "@/tema";

export type PropiedadesEnlaceGenerado = {
  url: string;
  /** Quien recibe el enlace, para titular el aviso cuando hay varios. */
  titulo?: string;
  /** Se llama cuando la persona confirma que ya guardó el enlace. */
  alCerrar?: () => void;
  /** Se llama cuando el enlace salió de la pantalla: se copió o la hoja del sistema lo compartió. */
  alGuardar?: () => void;
};

/**
 * Muestra una sola vez un enlace recién emitido. El servidor no lo guarda y
 * emitir otro termina el anterior, así que compartir nunca es el único camino:
 * si la hoja del sistema falla o se cancela, el enlace sigue a la vista.
 */
export function EnlaceGenerado({ url, titulo = "Enlace generado", alCerrar, alGuardar }: PropiedadesEnlaceGenerado) {
  const [nota, setNota] = useState<string | null>(null);

  const copiar = async () => {
    try {
      await Clipboard.setStringAsync(url);
      setNota("Enlace copiado.");
      alGuardar?.();
    } catch {
      setNota("No pudimos copiarlo. Mantén presionado el enlace para seleccionarlo.");
    }
  };

  const compartir = async () => {
    try {
      const resultado = await Share.share({ message: url, title: "Tu enlace de SIGECAT" });
      if (resultado.action === Share.sharedAction) alGuardar?.();
    } catch {
      // Cancelar o fallar la hoja del sistema no es un error: el enlace sigue visible.
    }
  };

  return (
    <Tarjeta tono="primaria">
      <Text style={[tipografia.cuerpoFuerte, estilos.titulo]}>{titulo}</Text>
      <Text style={[tipografia.nota, estilos.nota]}>
        Se muestra una sola vez. Cópialo o compártelo antes de cerrar este aviso.
      </Text>
      <Text selectable style={[tipografia.cuerpo, estilos.url]}>
        {url}
      </Text>
      <View style={estilos.acciones}>
        <Boton etiqueta="Copiar" variante="secundario" alPresionar={() => void copiar()} />
        <Boton etiqueta="Compartir" alPresionar={() => void compartir()} />
      </View>
      {nota ? <Text style={[tipografia.nota, estilos.nota]}>{nota}</Text> : null}
      {alCerrar ? <Boton etiqueta="Ya lo guardé" variante="enlace" alPresionar={alCerrar} /> : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  titulo: { color: colores.texto },
  nota: { color: colores.textoSuave },
  url: { color: colores.texto },
  acciones: { gap: espacio.s },
});
