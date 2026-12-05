// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as revisiones from '../services/revisiones.js';
import { resetRevisionesMock } from '../mocks/revisiones.js';
import RevisionesCalificacion from '../solicitudes/RevisionesCalificacion';
import { ToastProvider } from '../components/Toast';

const renderizar = () => render(
  <ToastProvider>
    <MemoryRouter><RevisionesCalificacion /></MemoryRouter>
  </ToastProvider>,
);

const tabla = () => screen.findByRole('region', { name: 'Tabla de revisiones' });
const filas = (region) => within(region).getAllByRole('row').slice(1);

beforeEach(() => resetRevisionesMock());
afterEach(() => vi.restoreAllMocks());

describe('Calificaciones bajas', () => {
  it('la página conserva el título "Calificaciones bajas" y explica que son las notas 1 o 2', async () => {
    renderizar();
    expect(screen.getByRole('heading', { level: 1, name: 'Calificaciones bajas' })).toBeInTheDocument();
    expect(screen.getByText(/casos con nota 1 o 2/)).toBeInTheDocument();
    await tabla();
  });

  it('lista las abiertas con enlace al detalle y marca la vencida', async () => {
    renderizar();
    const region = await tabla();
    const [vencida, vigente] = filas(region);
    expect(within(vencida).getByRole('link', { name: 'SIG-00102' })).toHaveAttribute('href', '/solicitudes/SIG-00102');
    expect(within(vencida).getByText('Vencida')).toBeInTheDocument();
    expect(within(vigente).queryByText('Vencida')).not.toBeInTheDocument();
  });

  it('el cierre exige causa y acción, cuenta los caracteres y quita la revisión', async () => {
    const spy = vi.spyOn(revisiones, 'cerrar');
    renderizar();
    const region = await tabla();
    fireEvent.click(within(filas(region)[0]).getByRole('button', { name: 'Cerrar revisión' }));

    const dialogo = screen.getByRole('dialog', { name: 'Cerrar revisión de SIG-00102' });
    const confirmar = within(dialogo).getByRole('button', { name: 'Cerrar revisión' });
    fireEvent.click(confirmar);
    expect(within(dialogo).getByText('Describe la causa.')).toBeInTheDocument();
    expect(within(dialogo).getByText('Describe la acción correctiva o la justificación.')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();

    const causa = within(dialogo).getByLabelText('Causa *');
    expect(causa).toHaveAttribute('maxlength', '250');
    fireEvent.change(causa, { target: { value: 'Atención tardía' } });
    expect(within(dialogo).getByText('15/250')).toBeInTheDocument();
    fireEvent.change(within(dialogo).getByLabelText('Acción correctiva o justificación *'), { target: { value: 'Reasignar turnos' } });
    fireEvent.click(confirmar);

    expect(await screen.findByRole('status')).toHaveTextContent('Revisión cerrada.');
    expect(spy).toHaveBeenCalledWith(1, { causa: 'Atención tardía', accion: 'Reasignar turnos' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(filas(await tabla())).toHaveLength(1);
  });

  it('RN-019: el campo admite una acción correctiva o una justificación de no intervención', async () => {
    const spy = vi.spyOn(revisiones, 'cerrar');
    renderizar();
    const region = await tabla();
    fireEvent.click(within(filas(region)[0]).getByRole('button', { name: 'Cerrar revisión' }));
    const dialogo = screen.getByRole('dialog', { name: 'Cerrar revisión de SIG-00102' });

    expect(within(dialogo).getByText('Acción correctiva o justificación *')).toBeInTheDocument();
    expect(within(dialogo).queryByText('Acción correctiva *')).not.toBeInTheDocument();

    fireEvent.change(within(dialogo).getByLabelText('Causa *'), { target: { value: 'Expectativa fuera del alcance' } });
    fireEvent.change(within(dialogo).getByLabelText('Acción correctiva o justificación *'), {
      target: { value: 'No se interviene: el servicio se prestó según lo acordado' },
    });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cerrar revisión' }));
    await waitFor(() => expect(spy).toHaveBeenCalledWith(1, {
      causa: 'Expectativa fuera del alcance',
      accion: 'No se interviene: el servicio se prestó según lo acordado',
    }));
  });

  it('sin revisiones abiertas muestra el estado vacío', async () => {
    vi.spyOn(revisiones, 'listar').mockResolvedValue([]);
    renderizar();
    expect(await screen.findByText('No hay calificaciones bajas pendientes')).toBeInTheDocument();
  });

  it('un error de carga permite reintentar', async () => {
    const spy = vi.spyOn(revisiones, 'listar').mockRejectedValueOnce(new Error('caído')).mockResolvedValue([]);
    renderizar();
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('No hay calificaciones bajas pendientes')).toBeInTheDocument();
  });
});

describe('services/revisiones (modo API)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('lista con GET, fechas en UTC, y cierra con PUT', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opciones) => new Response(
      JSON.stringify(opciones.method === 'GET'
        ? [{ id: 7, solicitudCodigo: 'SOL-1', creadoEn: '2026-11-20T15:00:00', venceEn: '2026-11-23T15:00:00' }]
        : { id: 7, cerradaEn: '2026-11-21T10:00:00' }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const api = await import('../services/revisiones.js');

    const [r] = await api.listar();
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/api\/revisiones$/);
    expect(r).toMatchObject({ creadoEn: '2026-11-20T15:00:00Z', venceEn: '2026-11-23T15:00:00Z' });

    await api.cerrar(7, { causa: ' Demora ', accion: ' Capacitar ' });
    expect(fetchSpy.mock.calls[1][0]).toMatch(/\/api\/revisiones\/7$/);
    expect(fetchSpy.mock.calls[1][1].method).toBe('PUT');
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toEqual({ causa: 'Demora', accion: 'Capacitar' });
  });
});
