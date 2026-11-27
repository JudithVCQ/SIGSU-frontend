/**
 * plazoSolicitud.js — Plazo que se muestra en el detalle de una solicitud (RN-011 a RN-014).
 *
 * - REGISTRADA: revisión inicial = registro + plazo de REGISTRADA con prioridad MEDIA.
 * - Clasificada (En evaluación a En atención): límite de resolución. Usa `fechaLimite`
 *   del backend si llega; si no, registro + horas de RN-012 según la prioridad
 *   (marcado como calculado).
 * - RESUELTA/CERRADA: límite (si hay) y tiempo real en horas hábiles.
 * Vencer solo alerta (RN-014): no cambia el estado.
 */
import { ESTADO_UI_TO_API } from '../services/mappers';
import { obtenerFechaRegistro, textoRestante } from '../config/vigencia';
import {
  PRIORIDAD_POR_DEFECTO,
  codigoPrioridad,
  horasPlazoEstado,
  horasLimiteResolucion,
} from '../config/plazos';
import { sumarHorasHabiles, horasHabilesEntre, estaVencido } from './horasHabiles';

function aFecha(valor) {
  if (valor instanceof Date) return isNaN(valor.getTime()) ? null : valor;
  if (typeof valor === 'string' && valor) {
    const d = new Date(valor);
    return isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function estadoApiDe(solicitud) {
  return solicitud.estadoApi || ESTADO_UI_TO_API[solicitud.estado] || solicitud.estado || '';
}

/** Horas con coma decimal y como máximo un decimal (ej. "12,5"). */
export function formatearHoras(horas) {
  return String(Math.round(horas * 10) / 10).replace('.', ',');
}

/**
 * Límite de resolución (RN-012): fechaLimite del backend o calculado desde el registro.
 * @returns {{ fecha: Date|null, calculado: boolean, definido: boolean }}
 *   definido = false si la prioridad no tiene plazo (ej. URGENTE) y no llegó fechaLimite.
 */
export function limiteResolucion(solicitud) {
  const delBackend = aFecha(solicitud?.fechaLimite);
  if (delBackend) return { fecha: delBackend, calculado: false, definido: true };
  const horas = horasLimiteResolucion(codigoPrioridad(solicitud));
  if (horas == null) return { fecha: null, calculado: false, definido: false };
  const registro = obtenerFechaRegistro(solicitud);
  const fecha = registro ? sumarHorasHabiles(registro, horas) : null;
  return { fecha, calculado: Boolean(fecha), definido: true };
}

/**
 * Límite de resolución a enviar al clasificar (RN-012 y RN-013).
 * - Nuevo: registro + horas hábiles de RN-012 según la prioridad elegida.
 * - Una reclasificación solo puede ADELANTAR el límite: si ya hay fechaLimite,
 *   se envía la menor entre la actual y la nueva.
 * @param {object} solicitud
 * @param {object|string} prioridad  ítem de catálogo ({ codigo, nombre }) o código
 * @returns {{ fecha: Date|null, motivo: ''|'no-definido'|'sin-registro', conservaActual: boolean }}
 */
export function calcularLimiteClasificacion(solicitud, prioridad) {
  const actual = aFecha(solicitud?.fechaLimite);
  const horas = horasLimiteResolucion(codigoPrioridad(prioridad));
  const registro = obtenerFechaRegistro(solicitud);
  let nuevo = null;
  let motivo = '';
  if (horas == null) motivo = 'no-definido';
  else if (!registro) motivo = 'sin-registro';
  else nuevo = sumarHorasHabiles(registro, horas);

  if (actual && (!nuevo || actual.getTime() < nuevo.getTime())) {
    return { fecha: actual, motivo, conservaActual: true };
  }
  return { fecha: nuevo, motivo, conservaActual: false };
}

/**
 * Describe el plazo para la UI.
 * @returns {null | {
 *   tipo: 'revision'|'resolucion'|'finalizada'|'no-definido',
 *   fecha: Date|null, calculado: boolean, vencido: boolean,
 *   texto: string, horasReales: number|null }}
 *   null si no hay datos para calcular nada (la UI oculta el plazo).
 */
export function describirPlazoSolicitud(solicitud, ahora = new Date()) {
  if (!solicitud) return null;
  const estado = estadoApiDe(solicitud);

  if (estado === 'REGISTRADA') {
    const registro = obtenerFechaRegistro(solicitud);
    const fecha = registro
      ? sumarHorasHabiles(registro, horasPlazoEstado(PRIORIDAD_POR_DEFECTO, 'REGISTRADA'))
      : null;
    if (!fecha) return null;
    const vencido = estaVencido(fecha, ahora);
    return {
      tipo: 'revision',
      fecha,
      calculado: false,
      vencido,
      texto: vencido ? 'Plazo vencido' : textoRestante(fecha, ahora),
      horasReales: null,
    };
  }

  const limite = limiteResolucion(solicitud);

  if (estado === 'RESUELTA' || estado === 'CERRADA') {
    const registro = obtenerFechaRegistro(solicitud);
    const fin = aFecha(solicitud.resueltaEn) || aFecha(solicitud.cerradaEn);
    const horasReales = registro && fin ? horasHabilesEntre(registro, fin) : null;
    if (!limite.fecha && horasReales == null) return null;
    return {
      tipo: 'finalizada',
      fecha: limite.fecha,
      calculado: limite.calculado,
      vencido: false,
      texto: horasReales == null ? '' : `Tiempo real de resolución: ${formatearHoras(horasReales)} h hábiles`,
      horasReales,
    };
  }

  if (!limite.definido) {
    return { tipo: 'no-definido', fecha: null, calculado: false, vencido: false, texto: 'Plazo no definido', horasReales: null };
  }
  if (!limite.fecha) return null;

  const vencido = estaVencido(limite.fecha, ahora);
  return {
    tipo: 'resolucion',
    fecha: limite.fecha,
    calculado: limite.calculado,
    vencido,
    texto: vencido ? 'Plazo vencido' : textoRestante(limite.fecha, ahora),
    horasReales: null,
  };
}
