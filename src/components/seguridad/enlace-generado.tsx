import * as Clipboard from "expo-clipboard";
import { useState } from "react";
import { Platform, Share, StyleSheet, Text, View } from "react-native";

import { Boton, Tarjeta } from "@/components/ui";
import { colores, espacio, tipografia } from "@/tema";

export type PropiedadesEnlaceGenerado = {
  url: string;
  /** Quien recibe el enlace, para titular el aviso cuando hay varios. */
  titulo?: string;
  /** Se llama al pulsar "Ya lo guardé": la persona confirma que tiene el enlace. */
  alCerrar?: () => void;
  /** Se llama solo cuando el enlace se copió con éxito. Abrir Compartir no cuenta: no se sabe si se envió. */
  alGuardar?: () => void;
  /** El enlace ya está a salvo: se oculta "Ya lo guardé" y se indica. */
  guardado?: boolean;
};

/** react-native-web rechaza `Share.share` cuando el navegador no tiene Web Share (Firefox de escritorio, por ejemplo). */
function webSinCompartir(): boolean {
  if (Platform.OS !== "web") return false;
  const navegador = (globalThis as { navigator?: { share?: unknown } }).navigator;
  return typeof navegador?.share !== "function";
}

/**
 * Muestra una sola vez un enlace recién emitido. El servidor no lo guarda y
 * emitir otro termina el anterior, así que compartir nunca es el único camino:
 * si la hoja del sistema falla o se cancela, el enlace sigue a la vista.
 */
export function EnlaceGenerado({ url, titulo = "Enlace generado", alCerrar, alGuardar, guardado = false }: PropiedadesEnlaceGenerado) {
  const [nota, setNota] = useState<string | null>(null);

  const copiar = async (avisoExito = "Enlace copiado.") => {
    try {
      await Clipboard.setStringAsync(url);
      setNota(avisoExito);
      alGuardar?.();
    } catch {
      setNota("No pudimos copiarlo. Mantén presionado el enlace para seleccionarlo.");
    }
  };

  const compartir = async () => {
    setNota(null);
    if (webSinCompartir()) {
      await copiar("Enlace copiado. Pégalo donde quieras compartirlo.");
      return;
    }
    try {
      await Share.share({ message: url, title: "Tu enlace de SIGECAT" });
    } catch (fallo) {
      // Cerrar la hoja del navegador sin elegir nada es un AbortError: es cancelar, no fallar.
      if ((fallo as { name?: string } | null)?.name === "AbortError") return;
      setNota("No se pudo abrir Compartir. Usa Copiar.");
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
      {guardado ? <Text style={[tipografia.nota, estilos.nota]}>Enlace guardado.</Text> : null}
      {alCerrar && !guardado ? <Boton etiqueta="Ya lo guardé" variante="enlace" alPresionar={alCerrar} /> : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  titulo: { color: colores.texto },
  nota: { color: colores.textoSuave },
  url: { color: colores.texto },
  acciones: { gap: espacio.s },
});
