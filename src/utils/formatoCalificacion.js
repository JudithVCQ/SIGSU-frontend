/**
 * src/utils/formatoCalificacion.js — Formato de los indicadores de calificación (funciones puras).
 */

// En CLDR, 'es-PE' usa punto decimal ("4.3"); 'es' usa coma ("4,3"), que es lo que se muestra.
const FORMATO_PROMEDIO = new Intl.NumberFormat('es', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const FORMATO_PORCENTAJE = new Intl.NumberFormat('es', { maximumFractionDigits: 1, useGrouping: false });

/** Promedio con un decimal y coma (ej. 4.25 → "4,3"); '—' si no es un número. */
export function formatPromedio(n) {
  return typeof n === 'number' && Number.isFinite(n) ? FORMATO_PROMEDIO.format(n) : '—';
}

/** Promedio sobre 5, siempre sin espacios: 4.25 → "4,3/5" (mismo formato en todas las tarjetas). */
export function promedioSobreCinco(n) {
  return `${formatPromedio(n)}/5`;
}

/** Texto del KPI de promedio: "4,3/5", o "Sin calificaciones" si no hay notas. */
export function textoPromedioCalificacion(resumen) {
  if (!resumen?.total) return 'Sin calificaciones';
  return promedioSobreCinco(resumen.promedio);
}

/**
 * Participación = calificadas / atendidas (RESUELTA + CERRADA).
 * Ej. (2, 3) → "2 de 3 (67 %)". Sin casos atendidos → "Sin datos".
 * `porcentaje` (0–100) es el del backend; si no llega, se calcula.
 */
export function describirParticipacion(calificadas, atendidas, porcentaje) {
  if (typeof atendidas !== 'number' || !Number.isFinite(atendidas) || atendidas <= 0) return 'Sin datos';
  const c = typeof calificadas === 'number' && calificadas > 0 ? calificadas : 0;
  const pct = Math.round(Number.isFinite(porcentaje) ? porcentaje : (c / atendidas) * 100);
  return `${c} de ${atendidas} (${pct} %)`;
}

/** Porcentaje con coma decimal, hasta un decimal y espacio antes del signo: 42.857 → "42,9 %". */
export function textoPorcentaje(valor) {
  const n = Number(valor);
  return `${FORMATO_PORCENTAJE.format(Number.isFinite(n) ? n : 0)} %`;
}

/** Tiempo en horas hábiles: "4,0 h hábiles"; sin dato, "Sin datos". */
export function textoHorasHabiles(horas) {
  return Number.isFinite(horas) ? `${formatPromedio(horas)} h hábiles` : 'Sin datos';
}
