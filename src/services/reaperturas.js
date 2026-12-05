/** src/services/reaperturas.js — Reapertura de una solicitud resuelta (RN-016, RF-045). */
import { apiPost, apiPut } from './apiClient.js';
import { mapReapertura } from './mappers.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

const cargarMock = () => import('../mocks/reaperturas.js');

export const MAX_MOTIVO_REAPERTURA = 250;

/** Se emite al pedir o decidir una reapertura, para actualizar el contador del menú. */
export const EVENTO_REAPERTURAS = 'sigsu:reaperturas';

const avisarCambio = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_REAPERTURAS));
};

/** POST /api/solicitudes/{id}/reaperturas, sin cuerpo. */
export async function solicitar(solicitudId) {
  const respuesta = USE_MOCKS
    ? (await cargarMock()).solicitarReaperturaMock(solicitudId)
    : await apiPost(`/api/solicitudes/${solicitudId}/reaperturas`);
  avisarCambio();
  return mapReapertura(respuesta);
}

/**
 * PUT /api/solicitudes/{id}/reaperturas/{reaperturaId} (DecisionReaperturaRequest).
 * decision: 'APROBAR' (vuelve a EN_ATENCION) | 'RECHAZAR' (sigue RESUELTA).
 * El reaperturaId llega en SolicitudResponse; el motivo es obligatorio (hasta 250).
 */
export async function decidir(solicitudId, reaperturaId, { decision, motivo = '' }) {
  const texto = motivo.trim();
  if (!texto) throw new Error('Escribe el motivo de la decisión.');
  if (texto.length > MAX_MOTIVO_REAPERTURA) {
    throw new Error(`El motivo admite hasta ${MAX_MOTIVO_REAPERTURA} caracteres.`);
  }
  if (reaperturaId == null) throw new Error('No se encontró la reapertura pendiente. Recarga la página.');
  const body = { decision, motivo: texto };
  const respuesta = USE_MOCKS
    ? (await cargarMock()).decidirReaperturaMock(solicitudId, reaperturaId, body)
    : await apiPut(`/api/solicitudes/${solicitudId}/reaperturas/${reaperturaId}`, body);
  avisarCambio();
  return mapReapertura(respuesta);
}
