/**
 * Reasignación de técnico (RF-016). Funciones puras.
 * Una solicitud con responsable en ASIGNADA o EN_ATENCION puede pasar a otro técnico;
 * el estado y los plazos no cambian.
 */
import { ESTADO_UI_TO_API } from '../services/mappers.js';

const ESTADOS_REASIGNABLES = ['ASIGNADA', 'EN_ATENCION'];

const estadoApiDe = (s) => s?.estadoApi || ESTADO_UI_TO_API[s?.estado] || s?.estado || '';

const tieneResponsable = (s) =>
  s?.responsableId != null || Boolean(s?.responsable && s.responsable !== 'Sin asignar');

/** true si la solicitud admite "Reasignar técnico". */
export function esReasignable(solicitud) {
  return ESTADOS_REASIGNABLES.includes(estadoApiDe(solicitud)) && tieneResponsable(solicitud);
}

/** true si el técnico es el responsable actual (por id; en mocks, por nombre). */
export function esResponsableActual(solicitud, tecnico) {
  if (!solicitud || !tecnico) return false;
  if (solicitud.responsableId != null && tecnico.id != null) {
    return String(tecnico.id) === String(solicitud.responsableId);
  }
  return Boolean(solicitud.responsable) && tecnico.nombre === solicitud.responsable;
}
