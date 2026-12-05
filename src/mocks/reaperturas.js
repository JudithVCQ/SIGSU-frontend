// TEMPORAL: reaperturas simuladas (modo mocks). Mismo formato que ReaperturaResponse.
// La reapertura pendiente de cada solicitud se guarda en la propia solicitud
// (reaperturaPendiente + reaperturaId), igual que en SolicitudResponse.
// SIG-00115 arranca con la reapertura 1 pendiente (ver mocks/solicitudes.js).
import { getSolicitudesMock } from './solicitudes';

let siguienteId = 2;
let tocadas = new Map(); // solicitudId → estado previo, para restablecer en las pruebas

const solicitudMock = (id) => getSolicitudesMock().find((s) => s.id === Number(id));

const fallo = (status, message) => Object.assign(new Error(message), { status });

function recordar(s) {
  if (!tocadas.has(s.id)) {
    tocadas.set(s.id, {
      estado: s.estado,
      estadoApi: s.estadoApi,
      reaperturaPendiente: s.reaperturaPendiente,
      reaperturaId: s.reaperturaId ?? null,
    });
  }
}

export function solicitarReaperturaMock(solicitudId) {
  const s = solicitudMock(solicitudId);
  if (!s || s.estadoApi !== 'RESUELTA') throw fallo(400, 'Solo se puede reabrir una solicitud resuelta.');
  if (s.reaperturaPendiente) throw fallo(400, 'Ya hay una reapertura pendiente.');
  recordar(s);
  const id = siguienteId++;
  s.reaperturaPendiente = true;
  s.reaperturaId = id;
  return { id, solicitudId: s.id, solicitudCodigo: s.codigo, estado: 'PENDIENTE', solicitadaEn: new Date().toISOString() };
}

export function decidirReaperturaMock(solicitudId, reaperturaId, { decision, motivo }) {
  const s = solicitudMock(solicitudId);
  if (!s || !s.reaperturaPendiente || s.reaperturaId !== reaperturaId) {
    throw fallo(404, 'No hay una reapertura pendiente.');
  }
  recordar(s);
  s.reaperturaPendiente = false;
  s.reaperturaId = null;
  if (decision === 'APROBAR') {
    s.estado = 'En atención';
    s.estadoApi = 'EN_ATENCION';
  }
  return {
    id: reaperturaId,
    solicitudId: s.id,
    solicitudCodigo: s.codigo,
    estado: decision === 'APROBAR' ? 'APROBADA' : 'RECHAZADA',
    motivoDecision: motivo,
    decididaEn: new Date().toISOString(),
  };
}

/** Solo para pruebas. */
export function resetReaperturasMock() {
  tocadas.forEach((previo, id) => Object.assign(solicitudMock(id), previo));
  tocadas = new Map();
  siguienteId = 2;
}
