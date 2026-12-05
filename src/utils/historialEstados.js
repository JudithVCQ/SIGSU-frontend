/**
 * historialEstados.js — Prepara el historial de estados (HistorialEstadoResponse ya mapeado)
 * para las líneas de tiempo (Actividad del detalle y Trazabilidad de RevisarCerrar).
 *
 * - Cambio de estado (origen y destino presentes y distintos): título "Origen → Destino".
 * - Entrada sin cambio (falta origen o destino, o son iguales): evento con título según la
 *   observación (ej. "Asignación de técnico"), sin flecha.
 * - Un evento idéntico a un cambio de estado contiguo (mismo actor, misma observación y
 *   misma hora) no se duplica.
 * - Orden cronológico ascendente (RF-022): lo más antiguo arriba, lo más nuevo abajo.
 */

const ts = (d) => {
  if (!d) return null;
  const t = d instanceof Date ? d.getTime() : new Date(d).getTime();
  return Number.isNaN(t) ? null : t;
};

const texto = (v) => String(v ?? '').trim();
const igual = (a, b) => texto(a).toLowerCase() === texto(b).toLowerCase();

/** true si la entrada registra un cambio real de estado. */
export function esCambioDeEstado(h) {
  const origen = texto(h?.estadoOrigen);
  const destino = texto(h?.estadoDestino);
  return Boolean(origen && destino && origen !== destino);
}

const autorDe = (h) => texto(h?.actorNombre || h?.cambiadoPor);

/** Misma hora: misma fecha con menos de un minuto de diferencia, o el mismo texto de hora. */
function mismaHora(a, b) {
  const ta = ts(a.cambiadoEn);
  const tb = ts(b.cambiadoEn);
  if (ta != null && tb != null) return Math.abs(ta - tb) < 60_000;
  return Boolean(texto(a.tiempo)) && texto(a.tiempo) === texto(b.tiempo);
}

/** Título de una entrada sin cambio de estado. */
function tituloEvento(h) {
  if (texto(h.observacion)) return texto(h.observacion);
  if (texto(h.estadoDestino)) return `Estado: ${texto(h.estadoDestino)}`;
  return 'Evento registrado';
}

/**
 * Devuelve las entradas listas para mostrar, en orden cronológico ascendente:
 * [{ key, tipo: 'estado' | 'evento', titulo, autor, detalle, tiempo, orden, seq }].
 * Las entradas sin fecha conservan su posición relativa al final.
 */
export function prepararHistorial(historial = []) {
  const ordenadas = (Array.isArray(historial) ? historial : [])
    .filter(Boolean)
    .map((h, i) => ({ h, i, orden: ts(h.cambiadoEn) ?? Infinity }))
    .sort((a, b) => (a.orden !== b.orden ? (a.orden < b.orden ? -1 : 1) : a.i - b.i));

  // Quita los eventos idénticos a un cambio de estado contiguo
  const sinDuplicados = ordenadas.filter(({ h }, idx) => {
    if (esCambioDeEstado(h)) return true;
    const vecinos = [ordenadas[idx - 1], ordenadas[idx + 1]].filter(Boolean).map((v) => v.h);
    return !vecinos.some((v) => esCambioDeEstado(v)
      && igual(autorDe(v), autorDe(h))
      && igual(v.observacion, h.observacion)
      && mismaHora(v, h));
  });

  return sinDuplicados.map(({ h, i, orden }) => {
    const cambio = esCambioDeEstado(h);
    return {
      key: `h-${h.id ?? i}`,
      tipo: cambio ? 'estado' : 'evento',
      titulo: cambio ? `${texto(h.estadoOrigen)} → ${texto(h.estadoDestino)}` : tituloEvento(h),
      autor: autorDe(h),
      // En un evento la observación ya es el título: no se repite
      detalle: cambio ? texto(h.observacion) : '',
      tiempo: h.tiempo || '',
      orden,
      seq: i,
    };
  });
}
