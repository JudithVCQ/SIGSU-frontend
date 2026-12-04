/** src/services/reaperturas.js — Reapertura de una solicitud resuelta (RN-016). */
import { apiPost, apiPut } from './apiClient.js';
import { mapReapertura } from './mappers.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

const cargarMock = () => import('../mocks/reaperturas.js');

/** POST /api/solicitudes/{id}/reaperturas, sin cuerpo. */
export async function solicitar(solicitudId) {
  if (USE_MOCKS) {
    const { solicitarReaperturaMock } = await cargarMock();
    return mapReapertura(solicitarReaperturaMock(solicitudId));
  }
  return mapReapertura(await apiPost(`/api/solicitudes/${solicitudId}/reaperturas`));
}

/** PUT /api/solicitudes/{id}/reaperturas/{reaperturaId}; decision: 'APROBAR' | 'RECHAZAR'. */
export async function decidir(solicitudId, reaperturaId, { decision, motivo }) {
  const body = { decision, motivo };
  if (USE_MOCKS) {
    const { decidirReaperturaMock } = await cargarMock();
    return mapReapertura(decidirReaperturaMock(solicitudId, reaperturaId, body));
  }
  return mapReapertura(await apiPut(`/api/solicitudes/${solicitudId}/reaperturas/${reaperturaId}`, body));
}

/**
 * Id de la reapertura pendiente de una solicitud. El contrato aún no tiene cómo
 * consultarlo (docs/contrato-propuesto.md), así que en modo API devuelve null.
 */
export async function consultarPendienteId(solicitudId) {
  if (USE_MOCKS) {
    const { getReaperturaPendienteIdMock } = await cargarMock();
    return getReaperturaPendienteIdMock(solicitudId);
  }
  return null;
}
