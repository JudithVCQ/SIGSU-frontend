import { useEffect, useState } from 'react';

// Mismos cortes que las media queries (ver comentario al inicio de tokens.css)
const CONSULTA_MOVIL = '(max-width: 639px)';
const CONSULTA_TABLET = '(max-width: 1023px)';

function calcular() {
  const mm = globalThis.matchMedia;
  if (typeof mm !== 'function') return 'escritorio'; // sin matchMedia (pruebas): escritorio
  if (mm(CONSULTA_MOVIL).matches) return 'movil';
  if (mm(CONSULTA_TABLET).matches) return 'tablet';
  return 'escritorio';
}

/** Devuelve 'movil' (< 640px), 'tablet' (640–1023px) o 'escritorio' (≥ 1024px). */
export function useBreakpoint() {
  const [bp, setBp] = useState(calcular);

  useEffect(() => {
    const mm = globalThis.matchMedia;
    if (typeof mm !== 'function') return undefined;
    const listas = [mm(CONSULTA_MOVIL), mm(CONSULTA_TABLET)];
    const actualizar = () => setBp(calcular());
    listas.forEach((l) => l.addEventListener('change', actualizar));
    return () => listas.forEach((l) => l.removeEventListener('change', actualizar));
  }, []);

  return bp;
}
