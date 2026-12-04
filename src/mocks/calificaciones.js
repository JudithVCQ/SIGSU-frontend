// TEMPORAL: calificaciones simuladas (modo mocks). Mismo formato que CalificacionResponse.
import { getSolicitudesMock } from './solicitudes';
import { CALIFICACIONES_SEMILLA, calificacionSemilla } from './calificacionesSemilla';

const copiarSemillas = () => new Map(
  Object.entries(CALIFICACIONES_SEMILLA).map(([id, versiones]) => [Number(id), [...versiones]]),
);

let historiales = copiarSemillas();

const solicitudMock = (id) => getSolicitudesMock().find((s) => s.id === Number(id));

const fallo = (status, message) => Object.assign(new Error(message), { status });

export function consultarCalificacionMock(solicitudId) {
  const versiones = historiales.get(Number(solicitudId));
  if (!versiones?.length) return null;
  return {
    solicitudId: Number(solicitudId),
    ...versiones[versiones.length - 1],
    historial: [...versiones],
  };
}

function guardarVersion(solicitudId, { nota, comentario }) {
  const id = Number(solicitudId);
  const version = { nota, comentario: comentario ?? '', creadoEn: new Date().toISOString() };
  historiales.set(id, [...(historiales.get(id) ?? []), version]);
  const solicitud = solicitudMock(id);
  if (solicitud) solicitud.calificacion = { ...version };
  return consultarCalificacionMock(id);
}

export function registrarCalificacionMock(solicitudId, datos) {
  if (historiales.has(Number(solicitudId))) throw fallo(400, 'Esta solicitud ya fue calificada.');
  return guardarVersion(solicitudId, datos);
}

export function editarCalificacionMock(solicitudId, datos) {
  if (!historiales.has(Number(solicitudId))) throw fallo(404, 'La solicitud aún no tiene calificación.');
  return guardarVersion(solicitudId, datos);
}

/**
 * Resumen para el dashboard: promedio de las notas vigentes, general y por técnico.
 * `solicitudIds` limita el resumen a los casos que pasan los filtros del dashboard.
 */
export function getResumenCalificacionesMock(solicitudIds) {
  const incluidas = solicitudIds ? new Set(solicitudIds.map(Number)) : null;
  const vigentes = [...historiales].filter(([id]) => !incluidas || incluidas.has(id)).map(([id, versiones]) => ({
    nota: versiones[versiones.length - 1].nota,
    responsable: solicitudMock(id)?.responsable || 'Sin asignar',
  }));
  const total = vigentes.length;
  const suma = vigentes.reduce((acc, c) => acc + c.nota, 0);

  const grupos = new Map();
  vigentes.forEach((c) => {
    const g = grupos.get(c.responsable) ?? { responsable: c.responsable, suma: 0, total: 0 };
    g.suma += c.nota;
    g.total += 1;
    grupos.set(c.responsable, g);
  });

  return {
    promedio: total ? suma / total : null,
    total,
    porTecnico: [...grupos.values()].map((g) => ({
      responsable: g.responsable,
      promedio: g.suma / g.total,
      total: g.total,
    })),
  };
}

/** Solo para pruebas: restablece las calificaciones semilla. */
export function resetCalificacionesMock() {
  historiales = copiarSemillas();
  getSolicitudesMock().forEach((s) => {
    if (s.id != null) s.calificacion = calificacionSemilla(s.id);
  });
}
