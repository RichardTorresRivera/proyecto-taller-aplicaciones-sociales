import { Alert, Platform } from "react-native";

type Confirmacion = {
  titulo: string;
  mensaje: string;
  etiquetaConfirmar: string;
  alConfirmar: () => void;
};

/** `Alert.alert` no hace nada en web: allí la confirmación es la del navegador. */
export function confirmarAccion({ titulo, mensaje, etiquetaConfirmar, alConfirmar }: Confirmacion) {
  if (Platform.OS === "web") {
    if (window.confirm(`${titulo}\n\n${mensaje}`)) alConfirmar();
    return;
  }
  Alert.alert(titulo, mensaje, [
    { text: "Cancelar", style: "cancel" },
    { text: etiquetaConfirmar, style: "destructive", onPress: alConfirmar },
  ]);
}
