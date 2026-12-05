/** src/services/notificaciones.js — Notificaciones internas del usuario (RN-020). */
import { apiGet, apiPut } from './apiClient.js';
import { mapNotificacion } from './mappers.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
const cargarMock = () => import('../mocks/notificaciones.js');

const instante = (n) => new Date(n.creadoEn || 0).getTime() || 0;

/**
 * GET /api/notificaciones, de la más reciente a la más antigua.
 * El backend filtra por destinatario; `rol` solo lo usan los mocks.
 */
export async function listar(rol) {
  const datos = USE_MOCKS
    ? (await cargarMock()).listarNotificacionesMock(rol)
    : await apiGet('/api/notificaciones');
  return (Array.isArray(datos) ? datos : [])
    .map(mapNotificacion)
    .sort((a, b) => instante(b) - instante(a));
}

/** PUT /api/notificaciones/{id}/leida. */
export async function marcarLeida(id) {
  const respuesta = USE_MOCKS
    ? (await cargarMock()).marcarLeidaMock(id)
    : await apiPut(`/api/notificaciones/${id}/leida`);
  return respuesta ? mapNotificacion(respuesta) : null;
}
