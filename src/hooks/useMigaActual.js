/**
 * useMigaActual.js — Permite que una página cambie la etiqueta de la última miga de
 * la ruta de navegación cuando la URL no basta (ej. RevisarCerrar con una reapertura
 * pendiente muestra "Revisar reapertura" en lugar de "Revisar y cerrar").
 *
 * AppLayout guarda { ruta, etiqueta } y el Header solo la usa si la ruta coincide con la
 * actual, así una etiqueta nunca queda pegada al navegar. Sin provider no hace nada.
 */
import { createContext, useContext, useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/** Valor: función estable para fijar { ruta, etiqueta } o null. */
export const MigaActualContext = createContext(null);

/** Fija la etiqueta de la última miga mientras la página esté montada; null o '' la quita. */
export function useMigaActual(etiqueta) {
  const fijar = useContext(MigaActualContext);
  const { pathname } = useLocation();
  useEffect(() => {
    if (!fijar || !etiqueta) return undefined;
    fijar({ ruta: pathname, etiqueta });
    return () => fijar(null);
  }, [fijar, etiqueta, pathname]);
}
