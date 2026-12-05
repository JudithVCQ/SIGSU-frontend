/**
 * calendario.js — Horario hábil de atención (RN-010, ERS 1.2).
 *
 * Lunes a viernes, 08:00–12:00 y 13:00–17:00 en America/Lima, sin feriados del Perú.
 * Lima está en UTC-5 todo el año (el Perú no usa horario de verano).
 * Un día hábil equivale a 8 horas.
 */

/** Desfase fijo de America/Lima respecto a UTC, en horas. */
export const OFFSET_LIMA_HORAS = -5;

/** Días hábiles según Date#getUTCDay sobre la hora de Lima (1 = lunes … 5 = viernes). */
export const DIAS_HABILES = [1, 2, 3, 4, 5];

/** Tramos hábiles del día, en horas de Lima [inicio, fin). */
export const TRAMOS_HABILES = [
  [8, 12],
  [13, 17],
];

/** Horas hábiles de un día completo. */
export const HORAS_DIA_HABIL = 8;

/**
 * Feriados nacionales del Perú ('AAAA-MM-DD').
 * Verificar con el calendario oficial cada año (pueden añadirse feriados por decreto).
 */
export const FERIADOS_PE = [
  '2026-01-01',
  '2026-04-02',
  '2026-04-03',
  '2026-05-01',
  '2026-06-07',
  '2026-06-29',
  '2026-07-23',
  '2026-07-28',
  '2026-07-29',
  '2026-08-06',
  '2026-08-30',
  '2026-10-08',
  '2026-11-01',
  '2026-12-08',
  '2026-12-09',
  '2026-12-25',
];

// Feriados ya cargados de /api/feriados (services/feriados.js); si no, la lista fija
let feriadosCargados = null;

export function setFeriadosCargados(fechas) {
  feriadosCargados = Array.isArray(fechas) && fechas.length > 0 ? fechas : null;
}

export function feriadosVigentes() {
  return feriadosCargados ?? FERIADOS_PE;
}
