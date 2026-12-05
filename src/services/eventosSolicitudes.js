/**
 * src/services/eventosSolicitudes.js — Aviso de que el estado de las solicitudes cambió.
 *
 * Mecanismo único para todos los roles: después de cada acción que cambia estados o
 * contadores (registrar, clasificar, asignar, iniciar atención, resolver, cerrar,
 * confirmar duplicado, pedir o decidir una reapertura, cerrar una revisión) se llama a
 * `avisarCambioSolicitudes()`. El Sidebar escucha el evento y vuelve a pedir sus
 * contadores de vistas rápidas (y el de revisiones abiertas).
 *
 * Quién avisa: los servicios que cubren los dos modos (mocks y API) avisan ellos mismos
 * (reaperturas, revisiones, confirmarDuplicado); en las acciones cuyo modo mocks vive en
 * la vista (clasificar, asignar, atención, cierre, registro), avisa la vista al terminar.
 */
export const EVENTO_SOLICITUDES = 'sigsu:solicitudes';

/** Emite el aviso de cambio. */
export function avisarCambioSolicitudes() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_SOLICITUDES));
}

/** Se suscribe al aviso; devuelve la función para cancelar la suscripción. */
export function escucharCambiosSolicitudes(callback) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(EVENTO_SOLICITUDES, callback);
  return () => window.removeEventListener(EVENTO_SOLICITUDES, callback);
}
