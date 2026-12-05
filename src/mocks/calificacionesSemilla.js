// TEMPORAL: calificaciones iniciales simuladas, por id de solicitud (versiones, de antigua a nueva).
function haceDias(diasAtras) {
  const d = new Date();
  d.setDate(d.getDate() - diasAtras);
  return d.toISOString();
}

// SIG-00118 (Resuelta) queda sin calificar a propósito para probar el formulario.
export const CALIFICACIONES_SEMILLA = {
  115: [{ nota: 5, comentario: 'Muy rápido, la red volvió a funcionar el mismo día.', creadoEn: haceDias(10) }],
  109: [
    { nota: 3, comentario: 'Tardaron en responder.', creadoEn: haceDias(14) },
    { nota: 4, comentario: 'Buena atención, aunque tardaron en responder.', creadoEn: haceDias(13) },
  ],
  102: [{ nota: 3, comentario: '', creadoEn: haceDias(17) }],
  98:  [{ nota: 5, comentario: 'Excelente trabajo.', creadoEn: haceDias(22) }],
};

/** Calificación vigente (la última versión) como la trae SolicitudResponse, o null. */
export function calificacionSemilla(solicitudId) {
  const versiones = CALIFICACIONES_SEMILLA[solicitudId];
  return versiones ? { ...versiones[versiones.length - 1] } : null;
}
