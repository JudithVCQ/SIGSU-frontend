/**
 * indicadoresDashboard.js — Textos de los KPI del dashboard que dependen de un
 * denominador (RF-032, RF-033). Sin base de cálculo se muestra "Sin datos", nunca "0 %"
 * ni "0,0 h hábiles".
 */
import { textoPorcentaje, textoHorasHabiles } from './formatoCalificacion';

const numero = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/**
 * Solicitudes válidas para el porcentaje resuelto: total menos duplicadas (RN-015 las
 * excluye de los porcentajes). Si el backend no envía duplicadas, se toma el total.
 */
export function baseResueltas(kpis) {
  return (numero(kpis?.total) ?? 0) - (numero(kpis?.duplicadas) ?? 0);
}

/** "42,9 %"; "Sin datos" si no hay solicitudes válidas o el porcentaje no llega. */
export function textoPorcentajeResuelto(kpis) {
  if (baseResueltas(kpis) <= 0) return 'Sin datos';
  const pct = numero(kpis?.porcentajeResuelto);
  return pct === null ? 'Sin datos' : textoPorcentaje(pct);
}

/** "4,0 h hábiles"; "Sin datos" si no hay casos atendidos o el tiempo llega null. */
export function textoTiempoPromedio(kpis) {
  if ((numero(kpis?.atendidas) ?? 0) <= 0) return 'Sin datos';
  const horas = numero(kpis?.tiempoPromedioAtencionHoras);
  return horas === null ? 'Sin datos' : textoHorasHabiles(horas);
}
