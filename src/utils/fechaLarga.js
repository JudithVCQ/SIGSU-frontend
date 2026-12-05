/** Fecha de calendario 'AAAA-MM-DD' en formato largo (ej. "martes, 28 de julio de 2026"). */
// No tiene hora: se formatea en UTC para que no retroceda un día
const FECHA_LARGA = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
});

export function fechaLarga(fecha) {
  const d = new Date(`${fecha}T00:00:00Z`);
  return isNaN(d.getTime()) ? String(fecha ?? '') : FECHA_LARGA.format(d);
}
