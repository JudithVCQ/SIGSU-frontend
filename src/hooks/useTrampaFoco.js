import { useEffect } from 'react';

const FOCALIZABLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Mientras `activo` es true: mueve el foco al contenedor, lo mantiene dentro con Tab / Mayús+Tab,
 * cierra con Esc (`onCerrar`) y devuelve el foco al elemento que lo tenía antes al desactivarse.
 */
export function useTrampaFoco(ref, activo, onCerrar) {
  useEffect(() => {
    const contenedor = ref.current;
    if (!activo || !contenedor) return undefined;
    const previo = document.activeElement;
    const lista = () => Array.from(contenedor.querySelectorAll(FOCALIZABLES));
    (lista()[0] || contenedor).focus();

    const alPulsar = (e) => {
      if (e.key === 'Escape') {
        onCerrar?.();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = lista();
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = items[0];
      const ultimo = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === primero || !contenedor.contains(document.activeElement))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (document.activeElement === ultimo || !contenedor.contains(document.activeElement))) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', alPulsar);
    return () => {
      document.removeEventListener('keydown', alPulsar);
      if (previo && typeof previo.focus === 'function') previo.focus();
    };
  }, [ref, activo, onCerrar]);
}
