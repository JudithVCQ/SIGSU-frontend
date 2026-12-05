/**
 * horasHabiles.js — Cómputo de horas hábiles (RN-010). Funciones puras.
 *
 * Se trabaja sobre la "hora de pared" de Lima: el instante UTC se desplaza el
 * desfase fijo de Lima y se leen los componentes con getUTC*, así el resultado
 * no depende de la zona horaria del navegador.
 */
import {
  OFFSET_LIMA_HORAS,
  DIAS_HABILES,
  TRAMOS_HABILES,
  feriadosVigentes,
} from '../config/calendario';

const MS_MIN = 60000;
const MS_HORA = 60 * MS_MIN;
const MS_DIA = 24 * MS_HORA;
const OFFSET_MS = OFFSET_LIMA_HORAS * MS_HORA;

const esFechaValida = (d) => d instanceof Date && !isNaN(d.getTime());

/** 'AAAA-MM-DD' del día de Lima representado por un instante desplazado. */
function claveDia(msLima) {
  return new Date(msLima).toISOString().slice(0, 10);
}

function esDiaHabil(msLima, feriados) {
  const dia = new Date(msLima).getUTCDay();
  return DIAS_HABILES.includes(dia) && !feriados.includes(claveDia(msLima));
}

/** Medianoche (hora de Lima) del día que contiene msLima. */
function inicioDia(msLima) {
  return Math.floor(msLima / MS_DIA) * MS_DIA;
}

/**
 * Suma horas hábiles a un instante.
 * Fuera de horario el cómputo empieza en la siguiente apertura; salta el almuerzo,
 * los fines de semana y los feriados.
 * @param {Date} inicio
 * @param {number} horas  horas hábiles (admite fracciones)
 * @param {string[]} [feriados]  fechas 'AAAA-MM-DD'
 * @returns {Date|null} null si los datos no son válidos
 */
export function sumarHorasHabiles(inicio, horas, feriados = feriadosVigentes()) {
  if (!esFechaValida(inicio) || typeof horas !== 'number' || !Number.isFinite(horas) || horas < 0) {
    return null;
  }
  let restante = Math.round(horas * MS_HORA);
  let cursor = inicio.getTime() + OFFSET_MS;

  // Límite de seguridad: ningún plazo razonable supera unos años de días.
  for (let i = 0; i < 3650; i += 1) {
    const dia = inicioDia(cursor);
    if (esDiaHabil(cursor, feriados)) {
      for (const [desde, hasta] of TRAMOS_HABILES) {
        const apertura = dia + desde * MS_HORA;
        const cierre = dia + hasta * MS_HORA;
        if (cursor < apertura) cursor = apertura;
        if (cursor < cierre) {
          const disponible = cierre - cursor;
          if (restante <= disponible) return new Date(cursor + restante - OFFSET_MS);
          restante -= disponible;
          cursor = cierre;
        }
      }
    }
    cursor = dia + MS_DIA;
  }
  return null;
}

/**
 * Horas hábiles transcurridas entre dos instantes (0 si fin ≤ inicio).
 * @returns {number|null} null si los datos no son válidos
 */
export function horasHabilesEntre(inicio, fin, feriados = feriadosVigentes()) {
  if (!esFechaValida(inicio) || !esFechaValida(fin)) return null;
  const finMs = fin.getTime() + OFFSET_MS;
  let cursor = inicio.getTime() + OFFSET_MS;
  let total = 0;
  while (cursor < finMs) {
    const dia = inicioDia(cursor);
    if (esDiaHabil(cursor, feriados)) {
      for (const [desde, hasta] of TRAMOS_HABILES) {
        const a = Math.max(cursor, dia + desde * MS_HORA);
        const b = Math.min(finMs, dia + hasta * MS_HORA);
        if (b > a) total += b - a;
      }
    }
    cursor = dia + MS_DIA;
  }
  return total / MS_HORA;
}

/** true si `ahora` ya pasó el límite. Sin límite válido devuelve false. */
export function estaVencido(limite, ahora) {
  if (!esFechaValida(limite) || !esFechaValida(ahora)) return false;
  return ahora.getTime() > limite.getTime();
}
