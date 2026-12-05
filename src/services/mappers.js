/**
 * mappers.js — Único punto de traducción backend ↔ UI.
 * NUNCA importes desde las páginas directamente: usa los servicios.
 */

import { VINCULOS } from '../config/constants.js';

// ---------------------------------------------------------------------------
// Estados
// ---------------------------------------------------------------------------

/** Convierte el enum del backend a la etiqueta visible en la UI */
export const ESTADO_API_TO_UI = {
  REGISTRADA:    'Registrada',
  EN_EVALUACION: 'En evaluación',
  ASIGNADA:      'Asignada',
  EN_ATENCION:   'En atención',
  RESUELTA:      'Resuelta',
  CERRADA:       'Cerrada',
};

/**
 * Etiqueta en español de un estado, reciba el código del backend ("EN_EVALUACION")
 * o la etiqueta ("En evaluación"). Nunca muestra el código interno de un estado conocido.
 */
export function etiquetaEstado(valor) {
  return ESTADO_API_TO_UI[valor] ?? valor ?? '';
}

/** Convierte la etiqueta UI de vuelta al valor del enum backend */
export const ESTADO_UI_TO_API = Object.fromEntries(
  Object.entries(ESTADO_API_TO_UI).map(([k, v]) => [v, k])
);

/** Lista ordenada de estados para filtros de UI */
export const ESTADOS_UI = Object.values(ESTADO_API_TO_UI);

/** Nivel numérico para la barra de progreso */
export const ESTADO_NIVEL = {
  Registrada:      0,
  'En evaluación': 1,
  Asignada:        2,
  'En atención':   3,
  Resuelta:        4,
  Cerrada:         5,
};

// ---------------------------------------------------------------------------
// Usuario
// ---------------------------------------------------------------------------

/** Enum de vínculo del backend → texto en español; '' si no llega. */
export function textoVinculo(vinculo) {
  if (!vinculo) return '';
  return VINCULOS[vinculo] ?? vinculo;
}

/**
 * Adapta UsuarioResponse del backend al objeto de sesión que usa la UI.
 * @param {object} u - UsuarioResponse del backend
 * @returns {object} - objeto de sesión normalizado
 */
export function mapUsuario(u) {
  if (!u) return null;
  return {
    id:        u.id,
    nombre:    [u.nombres, u.apellidos].filter(Boolean).join(' ').trim() || 'Usuario',
    nombres:   u.nombres ?? '',
    apellidos: u.apellidos ?? '',
    correo:    u.correo ?? '',
    rol:       u.rol ?? '',
    vinculo:   textoVinculo(u.vinculo),
    areaId:    u.areaId ?? null,
    activo:    u.activo ?? true,
  };
}

// ---------------------------------------------------------------------------
// Solicitud
// ---------------------------------------------------------------------------

/** Código en mayúsculas, sin tildes ni espacios extremos (ej. "Media" → "MEDIA"). */
function normalizarCodigo(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toUpperCase();
}

/**
 * Código de catálogo de la prioridad de una solicitud: CatalogoResponse.codigo de
 * /api/prioridades buscado por prioridadId; si no se encuentra, el nombre normalizado.
 * @param {object} s  SolicitudResponse
 * @param {object[]} [prioridades]  catálogo ya mapeado ({ id, codigo })
 */
export function codigoPrioridadDeSolicitud(s, prioridades = []) {
  if (!s) return '';
  const item = s.prioridadId != null
    ? prioridades.find((p) => String(p.id) === String(s.prioridadId))
    : null;
  return normalizarCodigo(item?.codigo || s.prioridadNombre);
}

/** CalificacionItemResponse → { nota, comentario, creadoEn } o null. */
export function mapCalificacionItem(c) {
  if (!c || c.nota == null) return null;
  return {
    nota:       c.nota,
    comentario: c.comentario ?? '',
    creadoEn:   parseFechaBackend(c.creadoEn),
  };
}

/** CalificacionResponse → vigente con su historial, o null si no hay nota. */
export function mapCalificacion(c) {
  const vigente = mapCalificacionItem(c);
  if (!vigente) return null;
  return {
    ...vigente,
    historial: (c.historial ?? []).map(mapCalificacionItem).filter(Boolean),
  };
}

/** ReaperturaResponse */
export function mapRevision(r) {
  if (!r) return null;
  return {
    id:              r.id,
    solicitudId:     r.solicitudId ?? null,
    solicitudCodigo: r.solicitudCodigo ?? '',
    causa:           r.causa ?? '',
    accion:          r.accion ?? '',
    venceEn:         parseFechaBackend(r.venceEn),
    creadoEn:        parseFechaBackend(r.creadoEn),
    cerradaEn:       parseFechaBackend(r.cerradaEn),
    supervisorNombre: r.supervisorNombre ?? '',
  };
}

export function mapNotificacion(n) {
  if (!n) return null;
  return {
    id:              n.id,
    solicitudId:     n.solicitudId ?? null,
    solicitudCodigo: n.solicitudCodigo ?? '',
    tipoEvento:      n.tipoEvento ?? '',
    mensaje:         n.mensaje ?? '',
    leida:           Boolean(n.leida),
    creadoEn:        parseFechaBackend(n.creadoEn),
  };
}

// "08:00:00" → "08:00", el formato de <input type="time">
const horaCorta = (h) => String(h ?? '').slice(0, 5);

export function mapPolitica(p) {
  if (!p) return null;
  return {
    id:                  p.id,
    version:             p.version,
    vigenteDesde:        parseFechaBackend(p.vigenteDesde),
    inicioManana:        horaCorta(p.inicioManana),
    finManana:           horaCorta(p.finManana),
    inicioTarde:         horaCorta(p.inicioTarde),
    finTarde:            horaCorta(p.finTarde),
    administradorNombre: p.administradorNombre ?? '',
    plazos: (p.plazos ?? []).map((x) => ({
      prioridadId:     x.prioridadId,
      prioridadNombre: x.prioridadNombre ?? '',
      categoriaId:     x.categoriaId ?? null,
      categoriaNombre: x.categoriaNombre ?? '',
      estado:          x.estado,
      horasHabiles:    x.horasHabiles,
    })),
  };
}

/** FeriadoResponse; las fechas son 'AAAA-MM-DD' y quedan ordenadas. */
export function mapCalendario(c) {
  return {
    version:      c?.version ?? null,
    vigenteDesde: parseFechaBackend(c?.vigenteDesde),
    feriados: (c?.feriados ?? [])
      .map((f) => ({ fecha: f.fecha, nombre: f.nombre ?? '' }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
  };
}

export function mapReapertura(r) {
  if (!r) return null;
  return {
    id:             r.id,
    solicitudId:    r.solicitudId ?? null,
    estado:         r.estado ?? '',
    solicitadaEn:   parseFechaBackend(r.solicitadaEn),
    decididaEn:     parseFechaBackend(r.decididaEn),
    motivoDecision: r.motivoDecision ?? '',
  };
}

/**
 * Adapta SolicitudResponse del backend al objeto que usan los componentes.
 * Conserva estadoApi para decisiones de lógica; estadoUi para mostrarlo.
 * @param {object} s  SolicitudResponse
 * @param {{ prioridades?: object[] }} [catalogos]  catálogo de prioridades (para el código)
 */
export function mapSolicitud(s, { prioridades = [] } = {}) {
  if (!s) return null;
  const estadoApi = s.estado ?? '';
  const estadoUi  = ESTADO_API_TO_UI[estadoApi] ?? estadoApi;
  return {
    // Identidad
    id:                 s.id,
    codigo:             s.codigo ?? '',
    // Datos principales
    titulo:             s.titulo ?? '',
    descripcion:        s.descripcion ?? '',
    ubicacion:          s.ubicacion ?? '',
    solucion:           s.solucion ?? '',
    // Estado (doble representación)
    estado:             estadoUi,          // para Badge y lógica de UI
    estadoApi:          estadoApi,         // para decisiones de acciones y envíos
    // Categoría / Área / Prioridad
    categoriaId:        s.categoriaId ?? null,
    categoria:          s.categoriaNombre ?? '',
    prioridadId:        s.prioridadId ?? null,
    prioridad:          s.prioridadNombre ?? '',
    // Código del catálogo /api/prioridades (por prioridadId) o nombre normalizado
    prioridadCodigo:    codigoPrioridadDeSolicitud(s, prioridades),
    areaId:             s.areaId ?? null,
    area:               s.areaNombre ?? '',
    // Responsable
    responsableId:      s.responsableId ?? null,
    responsable:        s.responsableNombre ?? 'Sin asignar',
    // Solicitante
    solicitanteId:      s.solicitanteId ?? null,
    solicitante:        s.solicitanteNombre ?? '',
    vinculoSolicitante: textoVinculo(s.vinculoSolicitante),
    // Plazos calculados por el backend (UTC sin zona → ISO UTC)
    limiteRevision:     parseFechaBackend(s.limiteRevision),
    limiteResolucion:   parseFechaBackend(s.limiteResolucion),
    // Solo respaldo: SolicitudResponse ya no lo incluye
    fechaLimite:        parseFechaBackend(s.fechaLimite),
    // Cierre (ej. duplicada confirmada) y referencia a la principal
    tipoCierre:               s.tipoCierre ?? '',
    solicitudPrincipalId:     s.solicitudPrincipalId ?? null,
    solicitudPrincipalCodigo: s.solicitudPrincipalCodigo ?? '',
    // Calificación vigente y reapertura pendiente
    calificacion:        mapCalificacionItem(s.calificacion),
    reaperturaPendiente: s.reaperturaPendiente === true,
    // Reapertura pendiente que el supervisor aprueba o rechaza; null si no hay
    reaperturaId:        s.reaperturaPendiente === true ? s.reaperturaId ?? null : null,
    // Fechas ISO (conserva el formato del backend; formatea en el componente)
    creadoEn:           parseFechaBackend(s.creadoEn),
    actualizadoEn:      parseFechaBackend(s.actualizadoEn),
    resueltaEn:         parseFechaBackend(s.resueltaEn),
    cerradaEn:          parseFechaBackend(s.cerradaEn),
    // Alias de compatibilidad para componentes que usan r.fecha
    fecha:              s.creadoEn ? formatFechaVisual(s.creadoEn) : '',
    // Alias de compatibilidad para responsable (mocks usan r.rolResponsable)
    rolResponsable:     '',
    // Evidencias y comentarios se cargan por separado
    evidencias:         [],
    comentarios:        [],
  };
}

// ---------------------------------------------------------------------------
// Seguimiento (comentario/nota de avance)
// ---------------------------------------------------------------------------

/**
 * SeguimientoResponse: { id, tipo, contenido, autorId, autorNombre, creadoEn }.
 * `creadoPorId` / `creadoPorNombre` (nombres antiguos) solo como respaldo.
 */
export function mapSeguimiento(s) {
  if (!s) return null;
  const autorId     = s.autorId ?? s.creadoPorId ?? null;
  const autorNombre = s.autorNombre ?? s.creadoPorNombre ?? '';
  return {
    id:           s.id,
    tipo:         s.tipo ?? 'COMENTARIO',
    texto:        s.contenido ?? '',
    autorId,
    autorNombre,
    // Alias usados por los componentes
    nombre:       autorNombre || 'Usuario',
    creadoPorId:  autorId,
    rol:          '',           // el backend no devuelve el rol en SeguimientoResponse
    tiempo:       s.creadoEn ? formatFechaVisual(s.creadoEn, true) : 'Ahora',
    creadoEn:     parseFechaBackend(s.creadoEn),
  };
}

// ---------------------------------------------------------------------------
// Evidencia
// ---------------------------------------------------------------------------

/** Tamaño legible: "640 KB" por debajo de 1 MB, "1.8 MB" en adelante. */
export function formatTamano(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '';
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

/**
 * EvidenciaResponse: { id, solicitudId, seguimientoId, nombreArchivo, tipoMime, tamanoBytes,
 * archivoUrl, autorId, autorNombre, creadoEn }.
 * `cargadoPorId` / `cargadoPorNombre` (nombres antiguos) solo como respaldo.
 */
export function mapEvidencia(e) {
  if (!e) return null;
  const nombreArchivo = e.nombreArchivo ?? 'archivo';
  const archivoUrl    = e.archivoUrl ?? null;
  const tamanoBytes   = typeof e.tamanoBytes === 'number' ? e.tamanoBytes : null;
  const autorId       = e.autorId ?? e.cargadoPorId ?? null;
  const autorNombre   = e.autorNombre ?? e.cargadoPorNombre ?? '';
  return {
    id:            e.id,
    solicitudId:   e.solicitudId ?? null,
    // Campos del backend conservados tal cual
    nombreArchivo,
    archivoUrl,
    tipoMime:      e.tipoMime ?? '',
    tamanoBytes,
    // Alias usados por los componentes
    nombre:        nombreArchivo,
    url:           archivoUrl,
    tamano:        formatTamano(tamanoBytes),
    seguimientoId: e.seguimientoId ?? null,
    autorId,
    autorNombre,
    cargadoPorId:  autorId,
    cargadoPor:    autorNombre,
    creadoEn:      parseFechaBackend(e.creadoEn),
  };
}

// ---------------------------------------------------------------------------
// Historial de estados
// ---------------------------------------------------------------------------

/**
 * HistorialEstadoResponse: { id, estadoOrigen, estadoDestino, actorId, actorNombre,
 * cambiadoEn, observacion }.
 * `cambiadoPorId` / `cambiadoPorNombre` (nombres antiguos) solo como respaldo.
 */
export function mapHistorialItem(h) {
  if (!h) return null;
  const actorId     = h.actorId ?? h.cambiadoPorId ?? null;
  const actorNombre = h.actorNombre ?? h.cambiadoPorNombre ?? '';
  return {
    id:             h.id,
    estadoOrigen:   ESTADO_API_TO_UI[h.estadoOrigen] ?? h.estadoOrigen ?? '',
    estadoDestino:  ESTADO_API_TO_UI[h.estadoDestino] ?? h.estadoDestino ?? '',
    actorId,
    actorNombre,
    // Alias usados por los componentes
    cambiadoPor:    actorNombre,
    cambiadoPorId:  actorId,
    observacion:    h.observacion ?? '',
    tiempo:         h.cambiadoEn ? formatFechaVisual(h.cambiadoEn, true) : '',
    cambiadoEn:     parseFechaBackend(h.cambiadoEn),
  };
}

// ---------------------------------------------------------------------------
// Catálogos (Categoría / Área / Prioridad)
// ---------------------------------------------------------------------------

export function parseNivel(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return val;
  const parsed = parseInt(val, 10);
  if (!isNaN(parsed)) return parsed;
  try {
    const decoded = atob(String(val).trim());
    const decodedNum = parseInt(decoded, 10);
    if (!isNaN(decodedNum)) return decodedNum;
  } catch {
    /* ignorar error si no es base64 */
  }
  return val;
}

export function mapCatalogo(c) {
  if (!c) return null;
  return {
    id:       c.id,
    codigo:   c.codigo ?? '',
    nombre:   c.nombre ?? '',
    nivel:    parseNivel(c.nivel),
    nivelRaw: c.nivel,
    activo:   c.activo ?? true,
  };
}

// ---------------------------------------------------------------------------
// Asignación
// ---------------------------------------------------------------------------

/**
 * AsignacionResponse: { id, solicitudId, solicitudCodigo, tecnicoId, tecnicoNombre,
 * supervisorId, supervisorNombre, asignadaEn, finalizadaEn }.
 * `asignadoPorId` / `asignadoPorNombre` (nombres antiguos) solo como respaldo.
 */
export function mapAsignacion(a) {
  if (!a) return null;
  const supervisorId     = a.supervisorId ?? a.asignadoPorId ?? null;
  const supervisorNombre = a.supervisorNombre ?? a.asignadoPorNombre ?? '';
  return {
    id:              a.id,
    solicitudId:     a.solicitudId,
    solicitudCodigo: a.solicitudCodigo ?? '',
    tecnicoId:       a.tecnicoId,
    tecnico:         a.tecnicoNombre ?? '',
    supervisorId,
    supervisorNombre,
    // Alias usados por los componentes
    asignadoPorId:   supervisorId,
    asignadoPor:     supervisorNombre,
    asignadaEn:      parseFechaBackend(a.asignadaEn),
    finalizadaEn:    parseFechaBackend(a.finalizadaEn),
  };
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export function mapDashboard(d) {
  if (!d) return null;
  return {
    total:                      d.total ?? 0,
    pendientes:                 d.pendientes ?? 0,
    atendidas:                  d.atendidas ?? 0,
    vencidas:                   d.vencidas ?? 0,
    // Cerradas como duplicadas (RF-028); null si no llega, para ocultar la tarjeta
    duplicadas:                 d.duplicadas ?? null,
    porcentajeResuelto:         d.porcentajeResuelto ?? null, // null = sin datos, no 0 %
    tiempoPromedioAtencionHoras: d.tiempoPromedioAtencionHoras ?? null, // null = sin datos, no 0 h
    porCategoria:               (d.porCategoria  ?? []).map(mapIndicador),
    porPrioridad:               (d.porPrioridad  ?? []).map(mapIndicador),
    porResponsable:             (d.porResponsable ?? []).map(mapIndicador),
    calificaciones:             mapResumenCalificaciones(d),
  };
}

/** Indicadores de calificación de DashboardResponse; null si no llegan. */
function mapResumenCalificaciones(d) {
  if (d.totalCalificaciones == null) return null;
  return {
    promedio:   d.totalCalificaciones ? d.calificacionPromedio ?? null : null,
    total:      d.totalCalificaciones,
    calificadas: d.totalCalificadas ?? d.totalCalificaciones,
    atendidas:  d.totalAtendidas ?? d.atendidas ?? 0,
    participacion: d.porcentajeParticipacion ?? null,
    porTecnico: (d.calificacionPorResponsable ?? [])
      .map((r) => ({
        responsable: r.tecnicoNombre || 'Sin asignar',
        promedio:    r.promedio ?? 0,
        total:       r.totalCalificaciones ?? 0,
      }))
      .sort((a, b) => b.promedio - a.promedio || b.total - a.total),
  };
}

function mapIndicador(i) {
  return { id: i.id, nombre: i.nombre ?? '', total: i.total ?? 0 };
}

// ---------------------------------------------------------------------------
// Helpers de fecha
// ---------------------------------------------------------------------------

const MESES = ['ene','feb','mar','abr','may','jun','jul','ago','set','oct','nov','dic'];

/**
 * Única traducción de fechas recibidas del backend.
 *
 * El backend devuelve las fechas en UTC pero sin designador de zona
 * (ej. "2026-11-13T23:36:09", LocalDateTime de Java, que son las 18:36 en Lima).
 * JavaScript interpreta ese formato como hora LOCAL y quedaría 5 h desfasado.
 * Esta función agrega la "Z" para que se interprete como UTC.
 * Algunos campos ya llegan con zona (OffsetDateTime, ej. "2026-12-04T15:02:05.73-05:00"):
 * esos se convierten al mismo instante en UTC.
 *  - Sin zona                         → se agrega "Z".
 *  - Con "Z" u offset (±hh:mm, ±hhmm, ±hh) → el mismo instante en UTC ("…Z", con milisegundos).
 *  - Más de 3 decimales (nanosegundos) → se recortan a milisegundos.
 *  - Espacio en lugar de "T"           → se acepta.
 *  - Solo fecha (YYYY-MM-DD) u otro texto → sin cambios.
 *  - null, undefined o ''              → null.
 * Devuelve un string ISO (no un Date) para que los objetos mapeados sigan siendo
 * serializables; los componentes lo convierten con new Date() o formatFechaVisual.
 */
const RE_FECHA_HORA = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/i;

/** "Z", "-05:00", "-0500" o "-05" → "Z" o "±hh:mm". */
function normalizarZona(zona) {
  if (/^z$/i.test(zona)) return 'Z';
  const digitos = zona.slice(1).replace(':', '');
  return `${zona[0]}${digitos.slice(0, 2)}:${digitos.slice(2, 4) || '00'}`;
}

export function parseFechaBackend(valor) {
  if (valor == null || valor === '') return null;
  if (typeof valor !== 'string') return valor;
  const texto = valor.trim();
  const partes = RE_FECHA_HORA.exec(texto);
  if (!partes) return texto;
  const [, fecha, hora, fraccion, zona] = partes;
  const decimales = fraccion ? `.${fraccion.slice(0, 3)}` : '';
  if (!zona) return `${fecha}T${hora}${decimales}Z`;
  const instante = Date.parse(`${fecha}T${hora}${decimales}${normalizarZona(zona)}`);
  return Number.isNaN(instante) ? texto : new Date(instante).toISOString();
}

export function formatFechaVisual(isoString, incluirHora = false) {
  if (!isoString) return '';
  const d = new Date(parseFechaBackend(isoString));
  if (isNaN(d.getTime())) return '';
  const dia  = String(d.getDate()).padStart(2, '0');
  const mes  = MESES[d.getMonth()];
  const anio = d.getFullYear();
  if (!incluirHora) return `${dia} ${mes}, ${anio}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${dia} ${mes}, ${anio} · ${hh}:${mm}`;
}

