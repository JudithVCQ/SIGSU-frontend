/**
 * cambioEstado.js — Evita llamadas redundantes a PUT /api/solicitudes/{id}/estado.
 *
 * Tras clasificar o asignar, el front solo pide el cambio de estado si la solicitud
 * (respuesta del backend o recargada) sigue ANTES del estado destino en el flujo.
 * Si ya está en el destino o más adelante, no se llama: cada llamada deja una entrada
 * más en el historial.
 */
export const FLUJO_ESTADOS = ['REGISTRADA', 'EN_EVALUACION', 'ASIGNADA', 'EN_ATENCION', 'RESUELTA', 'CERRADA'];

/** true solo si `estadoActual` es anterior a `destino` (ambos en formato backend). */
export function faltaAvanzarA(estadoActual, destino) {
  const actual = FLUJO_ESTADOS.indexOf(estadoActual);
  const objetivo = FLUJO_ESTADOS.indexOf(destino);
  return actual >= 0 && objetivo >= 0 && actual < objetivo;
}
