/**
 * vigencia.js — Utilidades de fecha para plazos (hora de Lima). El cálculo de plazos y
 * de vencimiento está en utils/plazoSolicitud.js (limiteRevision / limiteResolucion).
 */

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','set','oct','nov','dic'];

/** Obtiene la fecha de registro de una solicitud (compatibilidad con mocks) */
export function obtenerFechaRegistro(solicitud) {
  if (!solicitud) return null;
  if (solicitud.fechaRegistro instanceof Date)        return solicitud.fechaRegistro;
  if (typeof solicitud.fechaRegistro === 'string') {
    const p = new Date(solicitud.fechaRegistro);
    if (!isNaN(p.getTime())) return p;
  }
  if (solicitud.creadoEn) {
    const p = new Date(solicitud.creadoEn);
    if (!isNaN(p.getTime())) return p;
  }
  return null;
}

/** true si la solicitud ya está resuelta o cerrada (el plazo deja de correr). */
export function esFinalizada(solicitud) {
  if (!solicitud) return false;
  const e = solicitud.estadoApi ?? solicitud.estado;
  return e === 'RESUELTA' || e === 'Resuelta' || e === 'CERRADA' || e === 'Cerrada';
}

export const ZONA_LIMA = 'America/Lima';

const FORMATO_FECHA_HORA_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_LIMA,
  dateStyle: 'medium',
  timeStyle: 'short',
});

// en-CA da "YYYY-MM-DD": sirve para obtener el día de calendario en Lima
const FORMATO_DIA_LIMA = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_LIMA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Fecha y hora en America/Lima (ej. "15 nov. 2026, 6:59 p. m."); '' si es inválida. */
export function formatearFechaHoraLima(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  return FORMATO_FECHA_HORA_LIMA.format(date);
}

/** Día de calendario en Lima, como número de días desde la época. */
function diaLima(date) {
  const [y, m, d] = FORMATO_DIA_LIMA.format(date).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86400000;
}

/** Días de calendario (en Lima) entre dos fechas: b - a. */
function diasCalendario(a, b) {
  return Math.round(diaLima(b) - diaLima(a));
}

const MS_HORA = 3600000;

/**
 * Tiempo restante hasta una fecha límite vigente:
 * "Vence en N días" (24 h o más, días de calendario en Lima) o "Vence en X h".
 */
export function textoRestante(fecha, ahora) {
  const ref = ahora instanceof Date ? ahora : new Date();
  const restanteMs = fecha.getTime() - ref.getTime();
  if (restanteMs < 24 * MS_HORA) {
    const horas = Math.floor(restanteMs / MS_HORA);
    return horas < 1 ? 'Vence en menos de 1 h' : `Vence en ${horas} h`;
  }
  const dias = Math.max(1, diasCalendario(ref, fecha));
  return dias === 1 ? 'Vence en 1 día' : `Vence en ${dias} días`;
}

/** Formatea una fecha como "YYYY-MM-DD" en hora local (para <input type="date">). */
export function aFechaInput(date) {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Convierte el valor de un <input type="date"> ("YYYY-MM-DD") al final de ese
 * día en hora local, expresado en ISO (UTC). Devuelve null si es inválido.
 */
export function fechaInputAIso(valor) {
  if (!valor) return null;
  const d = new Date(`${valor}T23:59:59`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

/** Formatea una fecha para display visual (ej. "18 oct, 2026") */
export function formatearFechaVisual(date) {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return '';
  const dia = String(date.getDate()).padStart(2, '0');
  const mes = MESES[date.getMonth()];
  const anio = date.getFullYear();
  return `${dia} ${mes}, ${anio}`;
}
