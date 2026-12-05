// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import * as servicio from '../services/notificaciones.js';
import { resetNotificacionesMock, listarNotificacionesMock } from '../mocks/notificaciones.js';
import CampanaNotificaciones, { rutaDeNotificacion, INTERVALO_MS } from '../components/CampanaNotificaciones';
import { fechaRelativa } from '../utils/fechaRelativa';
import { ToastProvider } from '../components/Toast';

const solicitante = { id: 101, nombre: 'Camila Rojas', rol: 'SOLICITANTE' };
const tecnico = { id: 'DEV-TECNICO', nombre: 'Diego Morales', rol: 'TECNICO' };

function Ubicacion() {
  return <p data-testid="ruta">{useLocation().pathname}</p>;
}

const renderizar = (usuario = solicitante) => render(
  <ToastProvider>
    <MemoryRouter>
      <CampanaNotificaciones usuario={usuario} />
      <Ubicacion />
    </MemoryRouter>
  </ToastProvider>,
);

const campana = (n) => screen.findByRole('button', { name: `Notificaciones, ${n} sin leer` });

beforeEach(() => resetNotificacionesMock());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Campana de notificaciones', () => {
  it('cuenta las no leídas y abre el panel con mensaje, código y fecha relativa', async () => {
    renderizar();
    const boton = await campana(2);
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    expect(boton).toHaveTextContent('2');

    fireEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('dialog', { name: 'Notificaciones' });
    expect(within(panel).getByText('Tu solicitud fue resuelta.')).toBeInTheDocument();
    expect(within(panel).getByText('SIG-00118')).toBeInTheDocument();
    expect(within(panel).getByText('hace 3 h')).toBeInTheDocument();
    expect(within(panel).getAllByText('Sin leer:')).toHaveLength(2);
  });

  it('la insignia muestra 9+ cuando hay más de nueve', async () => {
    vi.spyOn(servicio, 'listar').mockResolvedValue(
      Array.from({ length: 12 }, (_, i) => ({ id: i, mensaje: 'm', leida: false, creadoEn: null })),
    );
    renderizar();
    expect(await campana(12)).toHaveTextContent('9+');
  });

  it('se cierra con Esc y con un clic afuera', async () => {
    renderizar();
    const boton = await campana(2);
    fireEvent.click(boton);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(boton);
    fireEvent.click(screen.getByTestId('notif-fondo'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('al hacer clic marca como leída y lleva a la solicitud', async () => {
    const spy = vi.spyOn(servicio, 'marcarLeida');
    renderizar();
    fireEvent.click(await campana(2));
    fireEvent.click(screen.getByRole('button', { name: /Tu solicitud fue resuelta/ }));
    expect(spy).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('ruta')).toHaveTextContent('/solicitudes/SIG-00118');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await campana(1)).toBeInTheDocument();
  });

  it('el técnico responsable va a su pantalla de atención', () => {
    expect(rutaDeNotificacion({ solicitudCodigo: 'SIG-00129' }, tecnico)).toBe('/tecnico/atencion/SIG-00129');
    expect(rutaDeNotificacion({ solicitudCodigo: 'SIG-00127' }, tecnico)).toBe('/solicitudes/SIG-00127');
    expect(rutaDeNotificacion({ solicitudCodigo: '' }, tecnico)).toBeNull();
  });

  it('"Marcar todas como leídas" marca una por una las no leídas', async () => {
    const spy = vi.spyOn(servicio, 'marcarLeida');
    renderizar();
    fireEvent.click(await campana(2));
    const todas = screen.getByRole('button', { name: 'Marcar todas como leídas' });
    fireEvent.click(todas);
    expect(await campana(0)).toBeInTheDocument();
    expect(spy.mock.calls.map(([id]) => id)).toEqual([1, 2]);
    expect(todas).toBeDisabled();
    expect(listarNotificacionesMock('SOLICITANTE').every((n) => n.leida)).toBe(true);
  });

  it('actualiza cada 60 s solo con la pestaña visible', async () => {
    vi.useFakeTimers();
    const spy = vi.spyOn(servicio, 'listar').mockResolvedValue([]);
    const visibilidad = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderizar();
    expect(spy).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(INTERVALO_MS));
    expect(spy).toHaveBeenCalledTimes(1);
    visibilidad.mockReturnValue('visible');
    await act(() => vi.advanceTimersByTimeAsync(INTERVALO_MS));
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it('un error de carga permite reintentar dentro del panel', async () => {
    const spy = vi.spyOn(servicio, 'listar').mockRejectedValue(new Error('caído'));
    renderizar();
    fireEvent.click(await campana(0));
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(spy.mock.calls.length).toBeGreaterThanOrEqual(3));
  });
});

describe('fechaRelativa', () => {
  const ahora = new Date('2026-11-30T17:00:00Z');
  it('usa minutos, horas, días y después la fecha de Lima', () => {
    expect(fechaRelativa('2026-11-30T16:59:40Z', ahora)).toBe('hace un momento');
    expect(fechaRelativa('2026-11-30T16:30:00Z', ahora)).toBe('hace 30 min');
    expect(fechaRelativa('2026-11-30T15:00:00Z', ahora)).toBe('hace 2 h');
    expect(fechaRelativa('2026-11-28T17:00:00Z', ahora)).toBe('hace 2 días');
    // 02:00 UTC del día 10 es todavía el 9 en Lima
    expect(fechaRelativa('2026-11-10T02:00:00Z', ahora)).toMatch(/^9 .*2026/);
    expect(fechaRelativa(null, ahora)).toBe('');
  });
});

describe('services/notificaciones (modo API)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('lista ordenada por fecha y marca como leída con PUT sin cuerpo', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opciones) => new Response(
      JSON.stringify(opciones.method === 'GET'
        ? [{ id: 1, creadoEn: '2026-11-20T10:00:00' }, { id: 2, creadoEn: '2026-11-21T10:00:00' }]
        : { id: 2, leida: true }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const api = await import('../services/notificaciones.js');

    expect((await api.listar('SOLICITANTE')).map((n) => n.id)).toEqual([2, 1]);
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/api\/notificaciones$/);
    await api.marcarLeida(2);
    expect(fetchSpy.mock.calls[1][0]).toMatch(/\/api\/notificaciones\/2\/leida$/);
    expect(fetchSpy.mock.calls[1][1]).toMatchObject({ method: 'PUT' });
    expect(fetchSpy.mock.calls[1][1].body).toBeUndefined();
  });
});
