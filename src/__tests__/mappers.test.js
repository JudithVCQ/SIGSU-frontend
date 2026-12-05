import { describe, it, expect } from 'vitest';
import {
  ESTADO_API_TO_UI,
  ESTADO_UI_TO_API,
  mapSolicitud,
  mapUsuario,
  parseNivel,
  parseFechaBackend,
  formatFechaVisual,
  mapSeguimiento,
  mapHistorialItem,
  mapAsignacion,
  mapEvidencia,
  formatTamano,
  etiquetaEstado,
} from '../services/mappers.js';
import { aFechaInput, fechaInputAIso } from '../config/vigencia.js';
import { limiteResolucion } from '../utils/plazoSolicitud.js';

describe('mappers.js', () => {
  describe('parseFechaBackend (fechas del backend en UTC, con o sin zona)', () => {
    it('agrega "Z" a fechas sin designador de zona', () => {
      expect(parseFechaBackend('2026-11-16T04:59:59')).toBe('2026-11-16T04:59:59Z');
      expect(parseFechaBackend('2026-11-16T04:59:59.123')).toBe('2026-11-16T04:59:59.123Z');
      expect(parseFechaBackend('2026-11-16T04:59')).toBe('2026-11-16T04:59Z');
    });

    it('fechas con "Z": el mismo instante en UTC; fechas sin hora, sin cambios', () => {
      expect(parseFechaBackend('2026-11-16T04:59:59Z')).toBe('2026-11-16T04:59:59.000Z');
      expect(parseFechaBackend('2026-11-16T04:59:59.000Z')).toBe('2026-11-16T04:59:59.000Z');
      expect(parseFechaBackend('2026-11-16T04:59:59z')).toBe('2026-11-16T04:59:59.000Z');
      expect(parseFechaBackend('2026-11-15')).toBe('2026-11-15');
    });

    it('fechas con offset (OffsetDateTime) se convierten al instante en UTC', () => {
      // Ejemplo real del backend: 15:02:05.73 en Lima = 20:02:05.730 UTC
      expect(parseFechaBackend('2026-12-04T15:02:05.73-05:00')).toBe('2026-12-04T20:02:05.730Z');
      expect(parseFechaBackend('2026-11-15T23:59:59-05:00')).toBe('2026-11-16T04:59:59.000Z');
      // Offset sin dos puntos o solo con horas
      expect(parseFechaBackend('2026-12-04T15:02:05-0500')).toBe('2026-12-04T20:02:05.000Z');
      expect(parseFechaBackend('2026-12-04T15:02:05-05')).toBe('2026-12-04T20:02:05.000Z');
      // Nanosegundos de Java: se recortan a milisegundos
      expect(parseFechaBackend('2026-12-04T15:02:05.123456789-05:00')).toBe('2026-12-04T20:02:05.123Z');
      expect(parseFechaBackend('2026-12-04T20:02:05.123456789')).toBe('2026-12-04T20:02:05.123Z');
      // Espacio en lugar de "T"
      expect(parseFechaBackend('2026-12-04 20:02:05')).toBe('2026-12-04T20:02:05Z');
    });

    it('con zona y sin zona, el mismo instante da la misma fecha visible en Lima', () => {
      const conZona = mapSolicitud({ id: 1, estado: 'ASIGNADA', creadoEn: '2026-12-04T15:02:05.73-05:00' });
      const sinZona = mapSolicitud({ id: 2, estado: 'ASIGNADA', creadoEn: '2026-12-04T20:02:05.73' });
      expect(new Date(conZona.creadoEn).getTime()).toBe(new Date(sinZona.creadoEn).getTime());
      expect(formatFechaVisual('2026-12-04T15:02:05.73-05:00', true))
        .toBe(formatFechaVisual('2026-12-04T20:02:05.73', true));
    });

    it('un texto que no es fecha se devuelve sin cambios', () => {
      expect(parseFechaBackend('no es fecha')).toBe('no es fecha');
      expect(parseFechaBackend('2026-13-45T99:99:99-05:00')).toBe('2026-13-45T99:99:99-05:00');
    });

    it('retorna null para valores vacíos', () => {
      expect(parseFechaBackend(null)).toBeNull();
      expect(parseFechaBackend(undefined)).toBeNull();
      expect(parseFechaBackend('')).toBeNull();
    });

    it('limiteResolucion del backend (UTC sin zona) se muestra con la misma fecha', () => {
      // Fin del 15/11 en hora local, tal como lo devolvería el backend (LocalDateTime, sin "Z").
      const devuelta = fechaInputAIso('2026-11-15').replace(/\.\d+Z$/, '').replace(/Z$/, '');
      const mapped = mapSolicitud({ id: 9, estado: 'ASIGNADA', limiteResolucion: devuelta });

      expect(aFechaInput(new Date(mapped.limiteResolucion))).toBe('2026-11-15');
      expect(aFechaInput(limiteResolucion(mapped).fecha)).toBe('2026-11-15');
      expect(limiteResolucion(mapped).calculado).toBe(false);
      expect(formatFechaVisual(devuelta)).toBe('15 nov, 2026');
    });

    it('acepta offsets positivos y +00:00', () => {
      expect(parseFechaBackend('2026-11-13T23:36:09+00:00')).toBe('2026-11-13T23:36:09.000Z');
      expect(parseFechaBackend('2026-11-13T23:36:09+05:30')).toBe('2026-11-13T18:06:09.000Z');
    });

    it('"2026-11-13T23:36:09" del backend es el mismo instante que 18:36 en Lima (UTC-5)', () => {
      const d = new Date(parseFechaBackend('2026-11-13T23:36:09'));
      expect(d.toISOString()).toBe('2026-11-13T23:36:09.000Z');
      expect(d.getTime()).toBe(Date.parse('2026-11-13T18:36:09-05:00'));
    });

    it('mapSolicitud convierte todos los campos de fecha', () => {
      const m = mapSolicitud({
        id: 11,
        estado: 'CERRADA',
        creadoEn:      '2026-11-13T23:36:09',
        actualizadoEn: '2026-11-14T10:00:00',
        resueltaEn:    '2026-11-14T12:00:00.5',
        cerradaEn:     '2026-11-14T15:00:00Z',
        limiteRevision:   '2026-11-14T15:00:00',
        limiteResolucion: '2026-11-16T04:59:59',
        fechaLimite:   '2026-11-16T04:59:59',
      });
      expect(m.limiteRevision).toBe('2026-11-14T15:00:00Z');
      expect(m.limiteResolucion).toBe('2026-11-16T04:59:59Z');
      expect(m.creadoEn).toBe('2026-11-13T23:36:09Z');
      expect(m.actualizadoEn).toBe('2026-11-14T10:00:00Z');
      expect(m.resueltaEn).toBe('2026-11-14T12:00:00.5Z');
      expect(m.cerradaEn).toBe('2026-11-14T15:00:00.000Z');
      expect(m.fechaLimite).toBe('2026-11-16T04:59:59Z');
    });

    it('mapSeguimiento, mapHistorialItem y mapAsignacion convierten sus fechas', () => {
      expect(mapSeguimiento({ id: 1, creadoEn: '2026-11-13T23:36:09' }).creadoEn).toBe('2026-11-13T23:36:09Z');
      expect(mapHistorialItem({ id: 1, cambiadoEn: '2026-11-13T23:36:09' }).cambiadoEn).toBe('2026-11-13T23:36:09Z');
      const a = mapAsignacion({ id: 1, asignadaEn: '2026-11-13T23:36:09', finalizadaEn: '2026-11-14T01:00:00' });
      expect(a.asignadaEn).toBe('2026-11-13T23:36:09Z');
      expect(a.finalizadaEn).toBe('2026-11-14T01:00:00Z');
      expect(mapAsignacion({ id: 2 }).finalizadaEn).toBeNull();
    });
  });

  describe('autores según el contrato (con respaldo a los nombres antiguos)', () => {
    it('mapSeguimiento lee autorId / autorNombre', () => {
      const m = mapSeguimiento({ id: 1, tipo: 'ACCION', contenido: 'Cambio de cable', autorId: 9, autorNombre: 'Diego Morales', creadoEn: '2026-11-13T23:36:09' });
      expect(m).toMatchObject({ autorId: 9, autorNombre: 'Diego Morales', nombre: 'Diego Morales', creadoPorId: 9, tipo: 'ACCION', texto: 'Cambio de cable' });
    });

    it('mapSeguimiento: creadoPorId / creadoPorNombre como respaldo; "Usuario" si no hay autor', () => {
      expect(mapSeguimiento({ id: 2, creadoPorId: 4, creadoPorNombre: 'Ana' })).toMatchObject({ autorId: 4, nombre: 'Ana', creadoPorId: 4 });
      expect(mapSeguimiento({ id: 3, autorNombre: 'Nuevo', creadoPorNombre: 'Viejo' }).nombre).toBe('Nuevo');
      expect(mapSeguimiento({ id: 4 })).toMatchObject({ autorId: null, autorNombre: '', nombre: 'Usuario' });
    });

    it('mapHistorialItem lee actorId / actorNombre', () => {
      const m = mapHistorialItem({ id: 1, estadoOrigen: 'ASIGNADA', estadoDestino: 'EN_ATENCION', actorId: 9, actorNombre: 'Diego Morales' });
      expect(m).toMatchObject({ actorId: 9, actorNombre: 'Diego Morales', cambiadoPor: 'Diego Morales', cambiadoPorId: 9, estadoDestino: 'En atención' });
    });

    it('mapHistorialItem: cambiadoPorId / cambiadoPorNombre como respaldo', () => {
      expect(mapHistorialItem({ id: 2, cambiadoPorId: 3, cambiadoPorNombre: 'Ana' })).toMatchObject({ actorId: 3, cambiadoPor: 'Ana' });
      expect(mapHistorialItem({ id: 3, actorNombre: 'Nuevo', cambiadoPorNombre: 'Viejo' }).cambiadoPor).toBe('Nuevo');
      expect(mapHistorialItem({ id: 4 })).toMatchObject({ actorId: null, cambiadoPor: '' });
    });

    it('mapAsignacion lee supervisorId / supervisorNombre', () => {
      const m = mapAsignacion({ id: 1, solicitudId: 7, tecnicoId: 9, tecnicoNombre: 'Diego Morales', supervisorId: 2, supervisorNombre: 'Ana Supervisora' });
      expect(m).toMatchObject({ supervisorId: 2, supervisorNombre: 'Ana Supervisora', asignadoPorId: 2, asignadoPor: 'Ana Supervisora', tecnico: 'Diego Morales' });
    });

    it('mapAsignacion: asignadoPorId / asignadoPorNombre como respaldo', () => {
      expect(mapAsignacion({ id: 2, asignadoPorId: 3, asignadoPorNombre: 'Ana' })).toMatchObject({ supervisorId: 3, asignadoPor: 'Ana' });
      expect(mapAsignacion({ id: 3, supervisorNombre: 'Nuevo', asignadoPorNombre: 'Viejo' }).asignadoPor).toBe('Nuevo');
      expect(mapAsignacion({ id: 4 })).toMatchObject({ supervisorId: null, asignadoPor: '' });
    });
  });

  describe('Mapeo de los 6 estados del backend', () => {
    const estadosBackend = [
      { api: 'REGISTRADA',    ui: 'Registrada' },
      { api: 'EN_EVALUACION', ui: 'En evaluación' },
      { api: 'ASIGNADA',      ui: 'Asignada' },
      { api: 'EN_ATENCION',   ui: 'En atención' },
      { api: 'RESUELTA',      ui: 'Resuelta' },
      { api: 'CERRADA',       ui: 'Cerrada' },
    ];

    it('traduce exactamente los 6 estados de API a UI', () => {
      estadosBackend.forEach(({ api, ui }) => {
        expect(ESTADO_API_TO_UI[api]).toBe(ui);
      });
      expect(Object.keys(ESTADO_API_TO_UI)).toHaveLength(6);
    });

    it('traduce inversamente los 6 estados de UI a API', () => {
      estadosBackend.forEach(({ api, ui }) => {
        expect(ESTADO_UI_TO_API[ui]).toBe(api);
      });
      expect(Object.keys(ESTADO_UI_TO_API)).toHaveLength(6);
    });

    it('mapSolicitud asigna estado (UI) y estadoApi (Backend) para cada uno de los 6 estados', () => {
      estadosBackend.forEach(({ api, ui }) => {
        const raw = { id: 1, codigo: 'SOL-001', estado: api, titulo: 'Prueba' };
        const mapped = mapSolicitud(raw);
        expect(mapped.estado).toBe(ui);
        expect(mapped.estadoApi).toBe(api);
      });
    });

    it('mapSolicitud conserva estado original si el backend envía un valor desconocido', () => {
      const raw = { id: 2, codigo: 'SOL-002', estado: 'DESCONOCIDO' };
      const mapped = mapSolicitud(raw);
      expect(mapped.estado).toBe('DESCONOCIDO');
      expect(mapped.estadoApi).toBe('DESCONOCIDO');
    });

    it('mapSolicitud retorna null si la entrada es nula o indefinida', () => {
      expect(mapSolicitud(null)).toBeNull();
      expect(mapSolicitud(undefined)).toBeNull();
    });

    it('mapSolicitud conserva fechaLimite solo como respaldo si llegara', () => {
      const raw = { id: 3, codigo: 'SOL-003', estado: 'ASIGNADA', fechaLimite: '2026-11-16T04:59:59.000Z' };
      expect(mapSolicitud(raw).fechaLimite).toBe('2026-11-16T04:59:59.000Z');
    });

    it('mapSolicitud deja los límites en null si el backend no los devuelve', () => {
      const m = mapSolicitud({ id: 4, codigo: 'SOL-004', estado: 'ASIGNADA' });
      expect(m.limiteRevision).toBeNull();
      expect(m.limiteResolucion).toBeNull();
      expect(m.fechaLimite).toBeNull();
    });

    it('mapSolicitud mapea cierre, duplicada, calificación y reapertura', () => {
      const m = mapSolicitud({
        id: 5,
        estado: 'CERRADA',
        tipoCierre: 'DUPLICADA',
        solicitudPrincipalId: 2,
        solicitudPrincipalCodigo: 'SOL-2026-000002',
        calificacion: { nota: 4, comentario: 'Bien', creadoEn: '2026-11-20T15:00:00' },
        reaperturaPendiente: true,
      });
      expect(m.tipoCierre).toBe('DUPLICADA');
      expect(m.solicitudPrincipalId).toBe(2);
      expect(m.solicitudPrincipalCodigo).toBe('SOL-2026-000002');
      expect(m.calificacion).toEqual({ nota: 4, comentario: 'Bien', creadoEn: '2026-11-20T15:00:00Z' });
      expect(m.reaperturaPendiente).toBe(true);
    });

    it('mapSolicitud usa valores seguros si faltan los campos nuevos', () => {
      const m = mapSolicitud({ id: 6, estado: 'RESUELTA' });
      expect(m.tipoCierre).toBe('');
      expect(m.solicitudPrincipalId).toBeNull();
      expect(m.solicitudPrincipalCodigo).toBe('');
      expect(m.calificacion).toBeNull();
      expect(m.reaperturaPendiente).toBe(false);
    });

    it('prioridadCodigo sale del catálogo /api/prioridades por prioridadId, no de SolicitudResponse', () => {
      const prioridades = [{ id: 7, codigo: 'ALTA', nombre: 'Muy urgente' }];
      const raw = { id: 8, estado: 'ASIGNADA', prioridadId: 7, prioridadNombre: 'Muy urgente', prioridadCodigo: 'BAJA' };
      expect(mapSolicitud(raw, { prioridades }).prioridadCodigo).toBe('ALTA');
    });

    it('sin catálogo, prioridadCodigo usa el nombre normalizado', () => {
      expect(mapSolicitud({ id: 9, prioridadId: 1, prioridadNombre: 'Media' }).prioridadCodigo).toBe('MEDIA');
      expect(mapSolicitud({ id: 10, prioridadNombre: 'Básica' }).prioridadCodigo).toBe('BASICA');
      expect(mapSolicitud({ id: 11 }).prioridadCodigo).toBe('');
    });
  });

  describe('mapEvidencia', () => {
    const raw = {
      id: 31,
      solicitudId: 11,
      seguimientoId: null,
      nombreArchivo: 'proyector.jpg',
      tipoMime: 'image/jpeg',
      tamanoBytes: 1887436,
      archivoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/solicitud_11_abc.jpg',
      autorId: 5,
      autorNombre: 'Camila Rojas',
      creadoEn: '2026-11-13T23:36:09',
    };

    it('conserva archivoUrl, tipoMime, nombreArchivo y tamanoBytes', () => {
      const m = mapEvidencia(raw);
      expect(m).toMatchObject({
        id: 31,
        solicitudId: 11,
        archivoUrl: raw.archivoUrl,
        tipoMime: 'image/jpeg',
        nombreArchivo: 'proyector.jpg',
        tamanoBytes: 1887436,
        // alias usados por los componentes
        url: raw.archivoUrl,
        nombre: 'proyector.jpg',
        tamano: '1.8 MB',
        autorId: 5,
        autorNombre: 'Camila Rojas',
        cargadoPorId: 5,
        cargadoPor: 'Camila Rojas',
      });
    });

    it('usa cargadoPorId / cargadoPorNombre solo como respaldo', () => {
      const antiguo = mapEvidencia({ id: 32, cargadoPorId: 6, cargadoPorNombre: 'Luis Torres' });
      expect(antiguo).toMatchObject({ autorId: 6, autorNombre: 'Luis Torres', cargadoPor: 'Luis Torres' });
      const ambos = mapEvidencia({ ...raw, cargadoPorId: 6, cargadoPorNombre: 'Luis Torres' });
      expect(ambos).toMatchObject({ autorId: 5, autorNombre: 'Camila Rojas', cargadoPor: 'Camila Rojas' });
    });

    it('convierte creadoEn como UTC', () => {
      expect(mapEvidencia(raw).creadoEn).toBe('2026-11-13T23:36:09Z');
    });

    it('usa respaldos si faltan campos', () => {
      const m = mapEvidencia({ id: 1 });
      expect(m).toMatchObject({ nombreArchivo: 'archivo', archivoUrl: null, tipoMime: '', tamanoBytes: null, tamano: '', creadoEn: null });
      expect(mapEvidencia(null)).toBeNull();
    });

    it('formatTamano usa KB por debajo de 1 MB', () => {
      expect(formatTamano(655360)).toBe('640 KB');
      expect(formatTamano(200)).toBe('1 KB');
      expect(formatTamano(5 * 1024 * 1024)).toBe('5.0 MB');
      expect(formatTamano(0)).toBe('');
      expect(formatTamano(null)).toBe('');
    });
  });

  describe('mapUsuario (nombres + apellidos y campos requeridos)', () => {
    it('concatena nombres y apellidos en el campo nombre', () => {
      const u = {
        id: 10,
        nombres: 'María Elena',
        apellidos: 'Vargas Paz',
        correo: 'maria.vargas@universidad.edu',
        rol: 'ADMINISTRADOR',
        areaId: 2,
        activo: true,
      };
      const res = mapUsuario(u);
      expect(res.nombre).toBe('María Elena Vargas Paz');
      expect(res.nombres).toBe('María Elena');
      expect(res.apellidos).toBe('Vargas Paz');
      expect(res.correo).toBe('maria.vargas@universidad.edu');
      expect(res.rol).toBe('ADMINISTRADOR');
      expect(res.areaId).toBe(2);
      expect(res.activo).toBe(true);
      expect(res.id).toBe(10);
    });

    it('maneja usuario con solo nombres', () => {
      const res = mapUsuario({ id: 11, nombres: 'Carlos' });
      expect(res.nombre).toBe('Carlos');
      expect(res.nombres).toBe('Carlos');
      expect(res.apellidos).toBe('');
    });

    it('maneja usuario con solo apellidos', () => {
      const res = mapUsuario({ id: 12, apellidos: 'Gómez' });
      expect(res.nombre).toBe('Gómez');
      expect(res.nombres).toBe('');
      expect(res.apellidos).toBe('Gómez');
    });

    it('asigna "Usuario" si no existen ni nombres ni apellidos', () => {
      const res = mapUsuario({ id: 13, correo: 'test@universidad.edu' });
      expect(res.nombre).toBe('Usuario');
      expect(res.nombres).toBe('');
      expect(res.apellidos).toBe('');
    });

    it('asigna activo: true por defecto si no viene definido en la respuesta', () => {
      const res = mapUsuario({ id: 14, nombres: 'Ana' });
      expect(res.activo).toBe(true);
    });

    it('retorna null si la entrada es nula o indefinida', () => {
      expect(mapUsuario(null)).toBeNull();
      expect(mapUsuario(undefined)).toBeNull();
    });
  });

  describe('parseNivel', () => {
    it('retorna el número directamente cuando se recibe un entero', () => {
      expect(parseNivel(1)).toBe(1);
      expect(parseNivel(5)).toBe(5);
      expect(parseNivel(10)).toBe(10);
    });

    it('convierte texto numérico a entero', () => {
      expect(parseNivel('1')).toBe(1);
      expect(parseNivel('3')).toBe(3);
      expect(parseNivel(' 4 ')).toBe(4);
    });

    it('decodifica valores numéricos codificados en base64', () => {
      const b64 = btoa('2');
      expect(parseNivel(b64)).toBe(2);
    });

    it('retorna null para null, undefined o cadena vacía', () => {
      expect(parseNivel(null)).toBeNull();
      expect(parseNivel(undefined)).toBeNull();
      expect(parseNivel('')).toBeNull();
    });

    it('retorna el valor original ante entradas no numéricas inesperadas', () => {
      expect(parseNivel('no-un-numero')).toBe('no-un-numero');
      const obj = { custom: true };
      expect(parseNivel(obj)).toBe(obj);
    });
  });
});


describe('etiquetaEstado', () => {
  it('muestra la etiqueta en español, reciba el código o la etiqueta', () => {
    expect(etiquetaEstado('EN_EVALUACION')).toBe('En evaluación');
    expect(etiquetaEstado('CERRADA')).toBe('Cerrada');
    expect(etiquetaEstado('En evaluación')).toBe('En evaluación');
    expect(etiquetaEstado(undefined)).toBe('');
  });
});
