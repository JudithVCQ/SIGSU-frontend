/** Fecha relativa corta ("hace 2 h"); pasada una semana, la fecha en America/Lima. */
import { ZONA_LIMA } from '../config/vigencia';

const FECHA_CORTA_LIMA = new Intl.DateTimeFormat('es-PE', {
  timeZone: ZONA_LIMA,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function fechaRelativa(valor, ahora = new Date()) {
  const fecha = valor ? new Date(valor) : null;
  if (!fecha || isNaN(fecha.getTime())) return '';
  const minutos = Math.floor((ahora.getTime() - fecha.getTime()) / 60000);
  if (minutos < 1) return 'hace un momento';
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias < 7) return dias === 1 ? 'hace 1 día' : `hace ${dias} días`;
  return FECHA_CORTA_LIMA.format(fecha);
}
