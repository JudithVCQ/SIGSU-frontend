/**
 * plazos.js — Política de plazos (ERS 1.2, RN-011 y RN-012).
 *
 * Plazos en horas hábiles por estado y prioridad. Las prioridades se reconocen por su
 * código de catálogo (ALTA, MEDIA, BAJA); una prioridad sin plazo definido (ej. URGENTE)
 * devuelve null y la UI muestra "Plazo no definido".
 */

/** RN-011: horas hábiles por estado. */
export const PLAZOS_POR_ESTADO = {
  ALTA:  { REGISTRADA: 2, EN_EVALUACION: 4,  ASIGNADA: 2, EN_ATENCION: 8,  RESUELTA: 24 },
  MEDIA: { REGISTRADA: 4, EN_EVALUACION: 8,  ASIGNADA: 4, EN_ATENCION: 24, RESUELTA: 24 },
  BAJA:  { REGISTRADA: 8, EN_EVALUACION: 16, ASIGNADA: 8, EN_ATENCION: 40, RESUELTA: 24 },
};

/** Antes de clasificar se aplica la prioridad MEDIA. */
export const PRIORIDAD_POR_DEFECTO = 'MEDIA';

const ESTADOS_HASTA_RESOLUCION = ['REGISTRADA', 'EN_EVALUACION', 'ASIGNADA', 'EN_ATENCION'];

/** RN-012: límite de resolución desde el registro = suma de los 4 primeros estados. */
export const LIMITE_RESOLUCION = Object.fromEntries(
  Object.entries(PLAZOS_POR_ESTADO).map(([codigo, plazos]) => [
    codigo,
    ESTADOS_HASTA_RESOLUCION.reduce((total, estado) => total + plazos[estado], 0),
  ])
);

/** Código en mayúsculas y sin tildes (ej. "Alta" → "ALTA"). */
function aCodigo(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Código de catálogo de una prioridad. Acepta un ítem del catálogo /api/prioridades
 * ({ codigo, nombre }) o un texto (código o nombre). Si no hay código, se usa el nombre
 * normalizado. Devuelve '' si no hay prioridad.
 * No le pases una solicitud: su `codigo` es el del caso. Usa `solicitud.prioridadCodigo`.
 */
export function codigoPrioridad(p) {
  if (p == null) return '';
  if (typeof p === 'string') return aCodigo(p);
  return aCodigo(p.codigo || p.nombre);
}

/** Horas hábiles del plazo de un estado según la prioridad; null si no está definido. */
export function horasPlazoEstado(codigo, estado) {
  const c = codigo || PRIORIDAD_POR_DEFECTO;
  return PLAZOS_POR_ESTADO[c]?.[estado] ?? null;
}

/** RN-012: horas hábiles del límite de resolución; null si la prioridad no tiene plazo. */
export function horasLimiteResolucion(codigo) {
  const c = codigo || PRIORIDAD_POR_DEFECTO;
  return LIMITE_RESOLUCION[c] ?? null;
}
