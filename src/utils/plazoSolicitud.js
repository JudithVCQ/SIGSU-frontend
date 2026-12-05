/**
 * plazoSolicitud.js — Plazo que se muestra de una solicitud (RN-011 a RN-014).
 *
 * Los plazos los calcula el backend y llegan en SolicitudResponse:
 * - `limiteRevision`: revisión inicial (se muestra en REGISTRADA).
 * - `limiteResolucion`: límite de resolución (se muestra una vez clasificada).
 * Si el campo no llega (modo mocks), se calcula aquí con la política de plazos
 * (config/plazos.js y config/calendario.js) y se marca `calculado` para rotularlo.
 * `fechaLimite` se acepta solo como respaldo de `limiteResolucion` si llegara.
 * Vencer solo alerta (RN-014): no cambia el estado.
 */
import { ESTADO_UI_TO_API } from '../services/mappers';
import { obtenerFechaRegistro, textoRestante, formatearFechaHoraLima } from '../config/vigencia';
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

function esFinalizadaApi(estado) {
  return estado === 'RESUELTA' || estado === 'CERRADA';
}

/** Horas con coma decimal y como máximo un decimal (ej. "12,5"). */
export function formatearHoras(horas) {
  return String(Math.round(horas * 10) / 10).replace('.', ',');
}

/** "Tiempo real de resolución: …"; con 0 horas, "menos de 1 h hábil". */
function textoTiempoReal(horas) {
  if (horas == null) return '';
  const valor = formatearHoras(horas);
  return `Tiempo real de resolución: ${valor === '0' ? 'menos de 1 h hábil' : `${valor} h hábiles`}`;
}

/**
 * Revisión inicial (RN-011): `limiteRevision` del backend o, si falta, registro +
 * plazo de REGISTRADA con prioridad MEDIA (calculado).
 * @returns {{ fecha: Date|null, calculado: boolean }}
 */
export function limiteRevision(solicitud) {
  const delBackend = aFecha(solicitud?.limiteRevision);
  if (delBackend) return { fecha: delBackend, calculado: false };
  const registro = obtenerFechaRegistro(solicitud);
  if (!registro) return { fecha: null, calculado: false };
  const fecha = sumarHorasHabiles(registro, horasPlazoEstado(PRIORIDAD_POR_DEFECTO, 'REGISTRADA'));
  return { fecha, calculado: Boolean(fecha) };
}

/**
 * Límite de resolución (RN-012): `limiteResolucion` del backend (o `fechaLimite` como
 * respaldo) o, si no llega, registro + horas de RN-012 según la prioridad (calculado).
 * @returns {{ fecha: Date|null, calculado: boolean, definido: boolean }}
 *   definido = false si la prioridad no tiene plazo (ej. URGENTE) y el backend no lo envió.
 */
export function limiteResolucion(solicitud) {
  const delBackend = aFecha(solicitud?.limiteResolucion) || aFecha(solicitud?.fechaLimite);
  if (delBackend) return { fecha: delBackend, calculado: false, definido: true };
  // Ojo: solicitud.codigo es el código del caso, no de la prioridad
  const horas = horasLimiteResolucion(codigoPrioridad(solicitud?.prioridadCodigo || solicitud?.prioridad));
  if (horas == null) return { fecha: null, calculado: false, definido: false };
  const registro = obtenerFechaRegistro(solicitud);
  const fecha = registro ? sumarHorasHabiles(registro, horas) : null;
  return { fecha, calculado: Boolean(fecha), definido: true };
}

/**
 * true si la solicitud superó su límite de resolución y sigue activa.
 * Única regla de "Vencida" para bandeja, tablas, dashboard y detalle (RN-014).
 */
export function solicitudVencida(solicitud, ahora = new Date()) {
  if (!solicitud) return false;
  if (esFinalizadaApi(estadoApiDe(solicitud))) return false;
  const { fecha } = limiteResolucion(solicitud);
  return estaVencido(fecha, ahora instanceof Date ? ahora : new Date());
}

/** "Vencida hace 3,5 h hábiles"; con menos de una hora hábil, "Vencida hace menos de 1 h hábil". */
export function textoRetraso(horas) {
  const valor = formatearHoras(horas ?? 0);
  if (valor === '0') return 'Vencida hace menos de 1 h hábil';
  return `Vencida hace ${valor} h ${valor === '1' ? 'hábil' : 'hábiles'}`;
}

/**
 * Detalle de una solicitud vencida (RF-034): el plazo incumplido (límite de resolución)
 * y el retraso en horas hábiles desde ese límite hasta `ahora` (horasHabilesEntre).
 * Usa la misma regla que solicitudVencida; null si no está vencida.
 * @returns {null | { limite: Date, horasRetraso: number, texto: string, plazoIncumplido: string, titulo: string }}
 */
export function describirVencimiento(solicitud, ahora = new Date()) {
  const momento = ahora instanceof Date ? ahora : new Date();
  if (!solicitudVencida(solicitud, momento)) return null;
  const { fecha } = limiteResolucion(solicitud);
  const horasRetraso = horasHabilesEntre(fecha, momento) ?? 0;
  const texto = textoRetraso(horasRetraso);
  const plazoIncumplido = `Plazo incumplido: resolución hasta ${formatearFechaHoraLima(fecha)} (hora de Lima)`;
  return { limite: fecha, horasRetraso, texto, plazoIncumplido, titulo: `${texto}. ${plazoIncumplido}` };
}

/** true si una revisión por calificación baja sigue abierta y pasó su `venceEn`. */
export function revisionVencida(revision, ahora = new Date()) {
  if (!revision || revision.cerradaEn) return false;
  return estaVencido(aFecha(revision.venceEn), ahora);
}

/**
 * true si clasificar sería una reclasificación (RN-013): la solicitud ya tiene
 * prioridad o su estado ya no es REGISTRADA. Sin estado conocido ni prioridad, no lo es.
 */
export function esReclasificacion(solicitud) {
  if (!solicitud) return false;
  if (solicitud.prioridadId != null && solicitud.prioridadId !== '') return true;
  const estado = estadoApiDe(solicitud);
  return Boolean(estado) && estado !== 'REGISTRADA';
}

/**
 * Vista previa del límite de resolución al clasificar (RN-012 y RN-013).
 * Es solo una estimación del front: el backend lo calcula y lo confirma al guardar.
 * - Estimado: registro + horas hábiles de RN-012 según la prioridad elegida.
 * - RN-013 (informativo): solo en una reclasificación (ya tenía prioridad o dejó de
 *   estar REGISTRADA). Si el estimado sería posterior al límite actual, se muestra el
 *   actual, porque una reclasificación solo puede adelantarlo. En la primera
 *   clasificación el límite actual es el provisional (MEDIA) y no se toma el mínimo.
 * @param {object} solicitud
 * @param {object|string} prioridad  ítem de catálogo ({ codigo, nombre }) o código
 * @returns {{ fecha: Date|null, motivo: ''|'no-definido'|'sin-registro', conservaActual: boolean }}
 */
export function estimarLimiteClasificacion(solicitud, prioridad) {
  const actual = esReclasificacion(solicitud)
    ? aFecha(solicitud?.limiteResolucion) || aFecha(solicitud?.fechaLimite)
    : null;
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
 *   texto: string, horasReales: number|null, horasRetraso?: number|null, titulo?: string }}
 *   En una vencida (resolución), `texto` es "Vencida hace X h hábiles" y `titulo` agrega el
 *   plazo incumplido.
 *   null si no hay datos para mostrar nada (la UI oculta el plazo).
 */
export function describirPlazoSolicitud(solicitud, ahora = new Date()) {
  if (!solicitud) return null;
  const estado = estadoApiDe(solicitud);

  if (estado === 'REGISTRADA') {
    const revision = limiteRevision(solicitud);
    if (!revision.fecha) return null;
    const vencido = estaVencido(revision.fecha, ahora);
    return {
      tipo: 'revision',
      fecha: revision.fecha,
      calculado: revision.calculado,
      vencido,
      texto: vencido ? 'Plazo vencido' : textoRestante(revision.fecha, ahora),
      horasReales: null,
    };
  }

  const limite = limiteResolucion(solicitud);

  if (esFinalizadaApi(estado)) {
    const registro = obtenerFechaRegistro(solicitud);
    const fin = aFecha(solicitud.resueltaEn) || aFecha(solicitud.cerradaEn);
    const horasReales = registro && fin ? horasHabilesEntre(registro, fin) : null;
    if (!limite.fecha && horasReales == null) return null;
    return {
      tipo: 'finalizada',
      fecha: limite.fecha,
      calculado: limite.calculado,
      vencido: false,
      texto: textoTiempoReal(horasReales),
      horasReales,
    };
  }

  if (!limite.definido) {
    return { tipo: 'no-definido', fecha: null, calculado: false, vencido: false, texto: 'Plazo no definido', horasReales: null };
  }
  if (!limite.fecha) return null;

  // Vencida (RF-034): el texto dice cuánto lleva de retraso en horas hábiles
  const vencimiento = describirVencimiento(solicitud, ahora);
  return {
    tipo: 'resolucion',
    fecha: limite.fecha,
    calculado: limite.calculado,
    vencido: Boolean(vencimiento),
    texto: vencimiento ? vencimiento.texto : textoRestante(limite.fecha, ahora),
    horasReales: null,
    horasRetraso: vencimiento ? vencimiento.horasRetraso : null,
    titulo: vencimiento ? vencimiento.titulo : '',
  };
}
