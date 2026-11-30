/**
 * duplicados.js — Prevención de duplicados al registrar (RF-052, RN-021). Funciones puras.
 *
 * Coincide si el mismo solicitante tiene un caso activo (Registrada a En atención) con el
 * mismo título Y la misma ubicación, comparados por separado tras normalizar el texto.
 */
import { ESTADO_UI_TO_API } from '../services/mappers';

export const ESTADOS_ACTIVOS = ['REGISTRADA', 'EN_EVALUACION', 'ASIGNADA', 'EN_ATENCION'];

/** Minúsculas, sin tildes, sin signos de puntuación, espacios colapsados y recortado. */
export function normalizarTexto(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function estadoApiDe(s) {
  return s.estadoApi || ESTADO_UI_TO_API[s.estado] || s.estado || '';
}

/**
 * Busca una solicitud activa con el mismo título y ubicación normalizados.
 * @param {object[]} solicitudes  solicitudes del propio solicitante
 * @param {{ titulo: string, ubicacion: string }} nueva
 * @returns {object|null} la solicitud que coincide, o null
 */
export function buscarDuplicadoActivo(solicitudes, { titulo, ubicacion }) {
  const t = normalizarTexto(titulo);
  const u = normalizarTexto(ubicacion);
  if (!t || !u || !Array.isArray(solicitudes)) return null;
  return (
    solicitudes.find(
      (s) =>
        s &&
        ESTADOS_ACTIVOS.includes(estadoApiDe(s)) &&
        normalizarTexto(s.titulo) === t &&
        normalizarTexto(s.ubicacion) === u
    ) || null
  );
}
