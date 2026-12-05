// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  esCalificable,
  plazoCalificacionVigente,
  invitaACalificar,
  consultar,
  registrar,
  editar,
  validarCalificacion,
  getResumenCalificaciones,
} from '../services/calificaciones.js';
import { resetCalificacionesMock } from '../mocks/calificaciones.js';
import { getSolicitudesMock } from '../mocks/solicitudes.js';

const ID_SIN_NOTA = 118; // SIG-00118, Carlos Peña

describe('services/calificaciones.js (modo mocks)', () => {
  beforeEach(() => resetCalificacionesMock());

  it('solo son calificables las RESUELTA o CERRADA que no sean duplicadas', () => {
    expect(esCalificable({ estadoApi: 'RESUELTA' })).toBe(true);
    expect(esCalificable({ estado: 'Cerrada' })).toBe(true);
    expect(esCalificable({ estadoApi: 'CERRADA', tipoCierre: 'DUPLICADA' })).toBe(false);
    expect(esCalificable({ estadoApi: 'EN_ATENCION' })).toBe(false);
    expect(esCalificable(null)).toBe(false);
  });

  it('registra la primera nota y actualiza la solicitud', async () => {
    expect(await consultar(ID_SIN_NOTA)).toBeNull();
    const nueva = await registrar(ID_SIN_NOTA, { nota: 4, comentario: '  Buen trabajo  ' });
    expect(nueva).toMatchObject({ nota: 4, comentario: 'Buen trabajo' });
    expect(nueva.historial).toHaveLength(1);
    expect(getSolicitudesMock().find((s) => s.id === ID_SIN_NOTA).calificacion).toMatchObject({ nota: 4 });
  });

  it('registrar dos veces falla; editar agrega una versión nueva', async () => {
    await registrar(ID_SIN_NOTA, { nota: 5 });
    await expect(registrar(ID_SIN_NOTA, { nota: 3 })).rejects.toThrow('ya fue calificada');
    const editada = await editar(ID_SIN_NOTA, { nota: 2, comentario: 'Volvió a fallar' });
    expect(editada).toMatchObject({ nota: 2, comentario: 'Volvió a fallar' });
    expect(editada.historial.map((v) => v.nota)).toEqual([5, 2]);
  });

  describe('plazo para calificar (168 h calendario tras el cierre)', () => {
    const cierre = new Date('2026-11-10T15:00:00Z');
    const cerrada = { codigo: 'SIG-00999', estadoApi: 'CERRADA', cerradaEn: cierre.toISOString() };
    const masHoras = (h) => new Date(cierre.getTime() + h * 3600000);

    it('RESUELTA sin cerrar: siempre se puede calificar', () => {
      expect(plazoCalificacionVigente({ estadoApi: 'RESUELTA' }, new Date('2030-01-01T00:00:00Z'))).toBe(true);
    });

    it('CERRADA: vigente hasta las 168 h inclusive y vencido después', () => {
      expect(plazoCalificacionVigente(cerrada, masHoras(1))).toBe(true);
      expect(plazoCalificacionVigente(cerrada, masHoras(168))).toBe(true);
      expect(plazoCalificacionVigente(cerrada, new Date(masHoras(168).getTime() + 1000))).toBe(false);
    });

    it('CERRADA sin cerradaEn no bloquea; un estado no finalizado no está vigente', () => {
      expect(plazoCalificacionVigente({ estado: 'Cerrada' }, masHoras(500))).toBe(true);
      expect(plazoCalificacionVigente({ estadoApi: 'EN_ATENCION' })).toBe(false);
    });

    it('invita a calificar solo si no hay nota, ni reapertura, y el plazo sigue vigente', () => {
      const ahora = masHoras(2);
      expect(invitaACalificar(cerrada, ahora)).toBe(true);
      expect(invitaACalificar({ ...cerrada, calificacion: { nota: 3 } }, ahora)).toBe(false);
      expect(invitaACalificar({ estadoApi: 'RESUELTA', reaperturaPendiente: true }, ahora)).toBe(false);
      expect(invitaACalificar(cerrada, masHoras(200))).toBe(false);
    });
  });

  it('valida nota entera de 1 a 5 y comentario de hasta 500 caracteres', async () => {
    expect(validarCalificacion({ nota: 0 })).not.toBe('');
    expect(validarCalificacion({ nota: 6 })).not.toBe('');
    expect(validarCalificacion({ nota: 3.5 })).not.toBe('');
    expect(validarCalificacion({ nota: 1 })).toBe('');
    expect(validarCalificacion({ nota: 5, comentario: 'x'.repeat(500) })).toBe('');
    expect(validarCalificacion({ nota: 5, comentario: 'x'.repeat(501) })).toContain('500');
    await expect(registrar(ID_SIN_NOTA, { nota: 9 })).rejects.toThrow('de 1 a 5');
  });

  it('el resumen usa la nota vigente de cada caso, general y por técnico', async () => {
    // Semillas vigentes: Diego Morales 5 y 4; Carlos Peña 3 y 5
    const r = await getResumenCalificaciones();
    expect(r.total).toBe(4);
    expect(r.promedio).toBeCloseTo(4.25);
    expect(r.porTecnico).toEqual([
      { responsable: 'Diego Morales', promedio: 4.5, total: 2 },
      { responsable: 'Carlos Peña', promedio: 4, total: 2 },
    ]);
  });
});

describe('services/calificaciones.js (modo API)', () => {
  let svc;
  let fetchSpy;

  const responder = (status, body) => fetchSpy.mockResolvedValueOnce(new Response(
    body === undefined ? '' : JSON.stringify(body),
    { status, headers: { 'content-type': 'application/json' } },
  ));

  beforeEach(async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    fetchSpy = vi.spyOn(globalThis, 'fetch');
    sessionStorage.setItem('sigsu.token', 'token-prueba');
    svc = await import('../services/calificaciones.js');
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  const llamada = () => fetchSpy.mock.calls.at(-1);

  it('consultar: GET con historial y fechas en UTC', async () => {
    responder(200, {
      solicitudId: 7, nota: 4, comentario: 'Bien', creadoEn: '2026-11-20T15:00:00',
      historial: [{ nota: 4, comentario: 'Bien', creadoEn: '2026-11-20T15:00:00' }],
    });
    const c = await svc.consultar(7);
    expect(llamada()[0]).toMatch(/\/api\/solicitudes\/7\/calificacion$/);
    expect(llamada()[1].method).toBe('GET');
    expect(c).toMatchObject({ nota: 4, creadoEn: '2026-11-20T15:00:00Z' });
    expect(c.historial).toHaveLength(1);
  });

  it('consultar: 404 o respuesta vacía devuelven null; otros errores se propagan', async () => {
    responder(404, { message: 'Sin calificación' });
    expect(await svc.consultar(7)).toBeNull();
    responder(200);
    expect(await svc.consultar(7)).toBeNull();
    responder(403, { message: 'No es tu solicitud' });
    await expect(svc.consultar(7)).rejects.toMatchObject({ status: 403 });
  });

  it('registrar usa POST y editar usa PUT, con { nota, comentario }', async () => {
    responder(200, { nota: 5, comentario: '', historial: [] });
    await svc.registrar(7, { nota: 5 });
    expect(llamada()[1].method).toBe('POST');
    expect(JSON.parse(llamada()[1].body)).toEqual({ nota: 5, comentario: '' });

    responder(200, { nota: 2, comentario: 'Falló', historial: [] });
    await svc.editar(7, { nota: 2, comentario: ' Falló ' });
    expect(llamada()[1].method).toBe('PUT');
    expect(JSON.parse(llamada()[1].body)).toEqual({ nota: 2, comentario: 'Falló' });
  });

  it('el resumen sale de GET /api/dashboard', async () => {
    responder(200, {
      atendidas: 4, totalAtendidas: 4, totalCalificadas: 2, totalCalificaciones: 2, calificacionPromedio: 3.5,
      calificacionPorResponsable: [
        { tecnicoId: 1, tecnicoNombre: 'Ana', totalCalificaciones: 1, promedio: 2 },
        { tecnicoId: 2, tecnicoNombre: 'Luis', totalCalificaciones: 1, promedio: 5 },
      ],
    });
    const r = await svc.getResumenCalificaciones();
    expect(llamada()[0]).toMatch(/\/api\/dashboard$/);
    expect(r).toMatchObject({ promedio: 3.5, total: 2, calificadas: 2, atendidas: 4 });
    expect(r.porTecnico.map((t) => t.responsable)).toEqual(['Luis', 'Ana']);
  });
});
