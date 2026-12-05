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

/** Id como texto sin espacios (5, "5" y " 5 " son el mismo); null si no hay id. */
const normalizarId = (id) => {
  if (id == null) return null;
  const texto = String(id).trim();
  return texto === '' ? null : texto;
};

/**
 * true si el técnico es el responsable actual: compara `responsableId` de la solicitud
 * con el `id` del técnico. Nunca por nombre ni por área; sin alguno de los dos ids, false.
 */
export function esResponsableActual(solicitud, tecnico) {
  const responsableId = normalizarId(solicitud?.responsableId);
  const tecnicoId = normalizarId(tecnico?.id);
  return responsableId != null && responsableId === tecnicoId;
}
