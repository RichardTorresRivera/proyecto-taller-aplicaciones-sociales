import { useState } from "react";
import { Text } from "react-native";

import { Boton } from "@/components/ui";
import { EnlaceGenerado } from "@/components/seguridad/enlace-generado";
import { useSesion } from "@/plataforma/seguridad/contexto-sesion";
import { colores, espacio, tipografia } from "@/tema";

export type PropiedadesCompartirEnlace = {
  cuentaId: string;
  tipo: "equipo" | "familia";
  /** Se llama al cerrar el aviso del enlace, no al emitirlo: recargar antes lo desmontaría. */
  alGenerar?: () => void;
};

/**
 * Emite el enlace y lo deja a la vista para copiarlo o compartirlo. Emitir
 * termina el enlace anterior, por eso el resultado no depende de la hoja de
 * compartir del sistema.
 */
export function CompartirEnlace({ cuentaId, tipo, alGenerar }: PropiedadesCompartirEnlace) {
  const { api } = useSesion();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const generar = async () => {
    setOcupado(true);
    setError(null);
    try {
      const respuesta = await api.emitirEnlace(cuentaId, tipo);
      setUrl(respuesta.url);
    } catch {
      setError("No pudimos generar el enlace. Inténtalo otra vez.");
    } finally {
      setOcupado(false);
    }
  };

  const cerrar = () => {
    setUrl(null);
    alGenerar?.();
  };

  if (url) return <EnlaceGenerado url={url} alCerrar={cerrar} />;

  return (
    <>
      <Boton
        etiqueta={tipo === "familia" ? "Generar enlace de familia" : "Generar enlace del equipo"}
        alPresionar={() => void generar()}
        cargando={ocupado}
      />
      {error ? (
        <Text style={[tipografia.nota, { color: colores.errorTexto, marginTop: espacio.s }]}>{error}</Text>
      ) : null}
    </>
  );
}
