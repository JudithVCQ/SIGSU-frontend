// TEMPORAL: reaperturas simuladas (modo mocks). Mismo formato que ReaperturaResponse.
import { getSolicitudesMock } from './solicitudes';

// SIG-00115 arranca con una reapertura pendiente (ver mocks/solicitudes.js)
const PENDIENTES_SEMILLA = [[115, 1]];

let pendientes = new Map(PENDIENTES_SEMILLA); // solicitudId → reaperturaId
let siguienteId = 2;
let tocadas = new Map(); // solicitudId → estado previo, para restablecer en las pruebas

const solicitudMock = (id) => getSolicitudesMock().find((s) => s.id === Number(id));

const fallo = (status, message) => Object.assign(new Error(message), { status });

function recordar(s) {
  if (!tocadas.has(s.id)) {
    tocadas.set(s.id, { estado: s.estado, estadoApi: s.estadoApi, reaperturaPendiente: s.reaperturaPendiente });
  }
}

export function getReaperturaPendienteIdMock(solicitudId) {
  return pendientes.get(Number(solicitudId)) ?? null;
}

export function solicitarReaperturaMock(solicitudId) {
  const s = solicitudMock(solicitudId);
  if (!s || s.estadoApi !== 'RESUELTA') throw fallo(400, 'Solo se puede reabrir una solicitud resuelta.');
  if (s.reaperturaPendiente) throw fallo(400, 'Ya hay una reapertura pendiente.');
  recordar(s);
  const id = siguienteId++;
  pendientes.set(s.id, id);
  s.reaperturaPendiente = true;
  return { id, solicitudId: s.id, solicitudCodigo: s.codigo, estado: 'PENDIENTE', solicitadaEn: new Date().toISOString() };
}

export function decidirReaperturaMock(solicitudId, reaperturaId, { decision, motivo }) {
  const s = solicitudMock(solicitudId);
  if (!s || pendientes.get(s.id) !== reaperturaId) throw fallo(404, 'No hay una reapertura pendiente.');
  recordar(s);
  pendientes.delete(s.id);
  s.reaperturaPendiente = false;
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
  pendientes = new Map(PENDIENTES_SEMILLA);
  siguienteId = 2;
}
