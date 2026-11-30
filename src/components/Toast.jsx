/**
 * Toast.jsx — Avisos flotantes globales (sin librerías).
 *
 * Uso:
 *   const toast = useToast();
 *   toast.success('Usuario actualizado.');      // se cierra solo a los 4 s
 *   toast.error('No se pudo guardar: …');       // queda hasta que se cierra
 *
 * - Éxito: role="status" + aria-live="polite". Error: role="alert".
 * - Todos tienen botón ✕ de 44 px.
 * - Arriba a la derecha (tablet y escritorio) o arriba al centro (móvil), fijos:
 *   flotan sobre el contenido sin desplazarlo.
 * - Solo para avisos de una acción. Los errores de validación siguen junto al campo
 *   y los estados persistentes de una pantalla siguen en línea.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import './toast.css';

export const DURACION_EXITO_MS = 4000;
const DURACION_SALIDA_MS = 160;

const ToastContext = createContext(null);

// Sin provider (p. ej. un componente probado aislado) los avisos se descartan sin romper.
const SIN_PROVIDER = { success: () => null, error: () => null, cerrar: () => {} };

export function useToast() {
  return useContext(ToastContext) ?? SIN_PROVIDER;
}

let siguienteId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const quitar = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((lista) => lista.filter((t) => t.id !== id));
  }, []);

  const cerrar = useCallback((id) => {
    // Marca la salida para animarla y luego lo quita
    setToasts((lista) => lista.map((t) => (t.id === id ? { ...t, saliendo: true } : t)));
    clearTimeout(timers.current.get(id));
    timers.current.set(id, setTimeout(() => quitar(id), DURACION_SALIDA_MS));
  }, [quitar]);

  const mostrar = useCallback((tipo, mensaje) => {
    if (!mensaje) return null;
    const id = siguienteId++;
    setToasts((lista) => [...lista, { id, tipo, mensaje, saliendo: false }]);
    if (tipo === 'success') {
      timers.current.set(id, setTimeout(() => cerrar(id), DURACION_EXITO_MS));
    }
    return id;
  }, [cerrar]);

  useEffect(() => {
    const mapa = timers.current;
    return () => mapa.forEach((t) => clearTimeout(t));
  }, []);

  const api = useMemo(() => ({
    success: (mensaje) => mostrar('success', mensaje),
    error: (mensaje) => mostrar('error', mensaje),
    cerrar,
  }), [mostrar, cerrar]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="toast-region" aria-label="Avisos">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast toast-${t.tipo}${t.saliendo ? ' toast-saliendo' : ''}`}
            {...(t.tipo === 'error'
              ? { role: 'alert' }
              : { role: 'status', 'aria-live': 'polite' })}
          >
            <span className="toast-icono" aria-hidden="true">
              <Icon name={t.tipo === 'error' ? 'alert' : 'check'} size={18} />
            </span>
            <p className="toast-mensaje">{t.mensaje}</p>
            <button
              type="button"
              className="toast-cerrar"
              aria-label="Cerrar aviso"
              onClick={() => cerrar(t.id)}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
