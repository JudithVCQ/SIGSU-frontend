/**
 * src/services/calificaciones.js — Calificación del servicio por el solicitante.
 *
 *  - GET  /api/solicitudes/{id}/calificacion → CalificacionResponse (vigente + historial)
 *  - POST /api/solicitudes/{id}/calificacion → primera calificación
 *  - PUT  /api/solicitudes/{id}/calificacion → versión nueva dentro del plazo
 * Con VITE_USE_MOCKS=true se usa src/mocks/calificaciones.js.
 * Las reglas reales las aplica el backend; las del front son de experiencia.
 */
import { CALIFICACION } from '../config/constants';
import { esFinalizada } from '../config/vigencia';
import { apiGet, apiPost, apiPut } from './apiClient.js';
import { mapCalificacion } from './mappers.js';
import { getDashboard } from './dashboard.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

const cargarMock = () => import('../mocks/calificaciones.js');
const ruta = (solicitudId) => `/api/solicitudes/${solicitudId}/calificacion`;

export const MENSAJE_PLAZO_CALIFICAR_TERMINADO = 'El plazo para calificar terminó';

/** Se califican las RESUELTA o CERRADA; una duplicada confirmada queda excluida (RN-015). */
export function esCalificable(solicitud) {
  return esFinalizada(solicitud) && solicitud.tipoCierre !== 'DUPLICADA';
}

/**
 * true si todavía se puede registrar o editar la calificación (RN-017):
 *  - RESUELTA sin cerrar: sí.
 *  - CERRADA: hasta CALIFICACION.horasPlazoTrasCierre horas calendario después de `cerradaEn`.
 *    Si `cerradaEn` no llega (campo opcional), no se bloquea: la regla real la aplica el backend.
 *  - Otro estado: no.
 */
export function plazoCalificacionVigente(solicitud, ahora = new Date()) {
  if (!esCalificable(solicitud)) return false;
  const estado = solicitud.estadoApi ?? solicitud.estado;
  if (estado !== 'CERRADA' && estado !== 'Cerrada') return true;
  if (!solicitud.cerradaEn) return true;
  const cierre = new Date(solicitud.cerradaEn);
  if (isNaN(cierre.getTime())) return true;
  const limite = cierre.getTime() + CALIFICACION.horasPlazoTrasCierre * 3600000;
  return ahora.getTime() <= limite;
}

/** true si conviene invitar al solicitante a calificar desde sus listas. */
export function invitaACalificar(solicitud, ahora = new Date()) {
  return !solicitud?.calificacion
    && !solicitud?.reaperturaPendiente
    && plazoCalificacionVigente(solicitud, ahora);
}

/** Valida los datos de una calificación. Devuelve el mensaje de error o ''. */
export function validarCalificacion({ nota, comentario } = {}) {
  const { puntajeMin, puntajeMax, maxComentario } = CALIFICACION;
  if (!Number.isInteger(nota) || nota < puntajeMin || nota > puntajeMax) {
    return `Selecciona una calificación de ${puntajeMin} a ${puntajeMax}.`;
  }
  if (comentario && comentario.length > maxComentario) {
    return `El comentario no puede superar los ${maxComentario} caracteres.`;
  }
  return '';
}

/** Calificación vigente con su historial, o null si aún no hay (404 o respuesta vacía). */
export async function consultar(solicitudId) {
  if (USE_MOCKS) {
    const { consultarCalificacionMock } = await cargarMock();
    return mapCalificacion(consultarCalificacionMock(solicitudId));
  }
  try {
    return mapCalificacion(await apiGet(ruta(solicitudId)));
  } catch (err) {
    if (err?.status === 404) return null;
    throw err;
  }
}

function cuerpo({ nota, comentario }) {
  const error = validarCalificacion({ nota, comentario });
  if (error) throw new Error(error);
  return { nota, comentario: (comentario ?? '').trim() };
}

/** Registra la primera calificación. */
export async function registrar(solicitudId, datos) {
  const body = cuerpo(datos);
  if (USE_MOCKS) {
    const { registrarCalificacionMock } = await cargarMock();
    return mapCalificacion(registrarCalificacionMock(solicitudId, body));
  }
  return mapCalificacion(await apiPost(ruta(solicitudId), body));
}

/** Edita la calificación: crea una versión nueva y conserva las anteriores. */
export async function editar(solicitudId, datos) {
  const body = cuerpo(datos);
  if (USE_MOCKS) {
    const { editarCalificacionMock } = await cargarMock();
    return mapCalificacion(editarCalificacionMock(solicitudId, body));
  }
  return mapCalificacion(await apiPut(ruta(solicitudId), body));
}

/**
 * Resumen para el dashboard del supervisor.
 * En modo API los datos vienen de GET /api/dashboard.
 * @returns {Promise<{ promedio: number|null, total: number,
 *   porTecnico: Array<{ responsable: string, promedio: number, total: number }> }>}
 */
export async function getResumenCalificaciones({ solicitudIds } = {}) {
  if (USE_MOCKS) {
    const { getResumenCalificacionesMock } = await cargarMock();
    const resumen = getResumenCalificacionesMock(solicitudIds);
    return {
      ...resumen,
      porTecnico: [...resumen.porTecnico].sort((a, b) => b.promedio - a.promedio || b.total - a.total),
    };
  }
  const dashboard = await getDashboard();
  return dashboard?.calificaciones ?? { promedio: null, total: 0, porTecnico: [] };
}
