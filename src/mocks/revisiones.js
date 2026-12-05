// TEMPORAL: revisiones por calificación baja (modo mocks). Mismo formato que RevisionResponse.
const MS_HORA = 3600000;
const desdeAhora = (horas) => new Date(Date.now() + horas * MS_HORA).toISOString();

// Dos abiertas: una con el plazo vencido y otra vigente
const semilla = () => [
  { id: 1, solicitudId: 102, solicitudCodigo: 'SIG-00102', creadoEn: desdeAhora(-96), venceEn: desdeAhora(-24), cerradaEn: null },
  { id: 2, solicitudId: 109, solicitudCodigo: 'SIG-00109', creadoEn: desdeAhora(-5),  venceEn: desdeAhora(48),  cerradaEn: null },
];

let revisiones = semilla();

export function listarRevisionesMock() {
  return revisiones.filter((r) => !r.cerradaEn).map((r) => ({ ...r }));
}

export function cerrarRevisionMock(id, { causa, accion }) {
  const revision = revisiones.find((r) => r.id === id && !r.cerradaEn);
  if (!revision) throw Object.assign(new Error('La revisión ya no está abierta.'), { status: 404 });
  Object.assign(revision, { causa, accion, cerradaEn: new Date().toISOString() });
  return { ...revision };
}

/** Solo para pruebas. */
export function resetRevisionesMock() {
  revisiones = semilla();
}
