// TEMPORAL: notificaciones simuladas (modo mocks). Mismo formato que NotificacionResponse.
const MS_MINUTO = 60000;
const hace = (minutos) => new Date(Date.now() - minutos * MS_MINUTO).toISOString();

const nota = (id, codigo, tipoEvento, mensaje, minutos, leida = false) => ({
  id,
  solicitudId: Number(codigo.replace(/\D/g, '')),
  solicitudCodigo: codigo,
  tipoEvento,
  mensaje,
  leida,
  creadoEn: hace(minutos),
});

const semilla = () => ({
  SOLICITANTE: [
    nota(1, 'SIG-00131', 'EN_ATENCION', 'Tu solicitud está en atención.', 25),
    nota(2, 'SIG-00118', 'RESUELTA', 'Tu solicitud fue resuelta.', 180),
    nota(3, 'SIG-00109', 'CERRADA', 'Tu solicitud fue cerrada.', 4320, true),
  ],
  SUPERVISOR: [
    nota(4, 'SIG-00133', 'REGISTRADA', 'Hay una solicitud nueva por clasificar.', 10),
    nota(5, 'SIG-00115', 'REAPERTURA_SOLICITADA', 'Pidieron reabrir una solicitud resuelta.', 120),
    nota(6, 'SIG-00102', 'CALIFICACION_BAJA', 'Hay una calificación baja por revisar.', 2880, true),
  ],
  TECNICO: [
    nota(7, 'SIG-00129', 'ASIGNADA', 'Se te asignó una solicitud.', 45),
    nota(8, 'SIG-00126', 'ASIGNADA', 'Se te asignó una solicitud.', 1560, true),
  ],
  ADMINISTRADOR: [
    nota(9, 'SIG-00098', 'CERRADA', 'Se cerró una solicitud.', 300),
    nota(10, 'SIG-00102', 'CERRADA', 'Se cerró una solicitud.', 5760, true),
  ],
});

let porRol = semilla();

export function listarNotificacionesMock(rol) {
  return (porRol[rol] ?? []).map((n) => ({ ...n }));
}

export function marcarLeidaMock(id) {
  const encontrada = Object.values(porRol).flat().find((n) => n.id === id);
  if (!encontrada) throw Object.assign(new Error('La notificación no existe.'), { status: 404 });
  encontrada.leida = true;
  return { ...encontrada };
}

/** Solo para pruebas. */
export function resetNotificacionesMock() {
  porRol = semilla();
}
