import { useCallback, useEffect, useState } from "react";

import { explicarError } from "./errores";

export type EstadoCarga<T> = {
  datos: T | null;
  error: string | null;
  cargando: boolean;
  recargar: () => void;
};

/** Carga datos de la API y permite repetir la consulta. */
export function useCarga<T>(cargar: () => Promise<T>, activo = true): EstadoCarga<T> {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (!activo) return;
    let vigente = true;
    void (async () => {
      try {
        const resultado = await cargar();
        if (!vigente) return;
        setDatos(resultado);
        setError(null);
      } catch (fallo) {
        const mensaje = await explicarError(fallo);
        if (!vigente) return;
        setError(mensaje);
      } finally {
        if (vigente) setCargando(false);
      }
    })();
    return () => {
      vigente = false;
    };
  }, [cargar, vuelta, activo]);

  const recargar = useCallback(() => {
    setCargando(true);
    setVuelta((valor) => valor + 1);
  }, []);

  return { datos, error, cargando, recargar };
}
