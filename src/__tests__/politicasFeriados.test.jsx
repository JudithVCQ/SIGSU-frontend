// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import * as politicas from '../services/politicas.js';
import * as feriados from '../services/feriados.js';
import { resetPoliticaMock } from '../mocks/politicas.js';
import { resetFeriadosMock } from '../mocks/feriados.js';
import { setFeriadosCargados, feriadosVigentes, FERIADOS_PE } from '../config/calendario.js';
import { validarPolitica, esValida } from '../administracion/validarPolitica';
import { fechaLarga } from '../utils/fechaLarga';
import PoliticaPlazos from '../administracion/PoliticaPlazos';
import Feriados from '../administracion/Feriados';
import { ToastProvider } from '../components/Toast';

const renderizar = (vista) => render(<ToastProvider>{vista}</ToastProvider>);

beforeEach(() => {
  resetPoliticaMock();
  resetFeriadosMock();
  setFeriadosCargados(null);
});
afterEach(() => {
  setFeriadosCargados(null);
  vi.restoreAllMocks();
});

describe('validarPolitica', () => {
  const horario = { inicioManana: '08:00', finManana: '12:00', inicioTarde: '13:00', finTarde: '17:00' };

  it('exige inicio < fin y que la mañana termine antes de la tarde', () => {
    expect(esValida(validarPolitica({ horario, horas: { a: '4' } }))).toBe(true);
    expect(validarPolitica({ horario: { ...horario, inicioManana: '12:00' }, horas: {} }).horario).toContain('mañana');
    expect(validarPolitica({ horario: { ...horario, finTarde: '12:30' }, horas: {} }).horario).toContain('tarde');
    expect(validarPolitica({ horario: { ...horario, finManana: '13:00' }, horas: {} }).horario).toContain('antes');
    expect(validarPolitica({ horario: { ...horario, finTarde: '' }, horas: {} }).horario).not.toBe('');
  });

  it('cada plazo es un entero de 1 o más', () => {
    const { horas } = validarPolitica({ horario, horas: { cero: '0', decimal: '1.5', vacio: '', bien: '1' } });
    expect(Object.keys(horas)).toEqual(['cero', 'decimal', 'vacio']);
  });
});

describe('Política de plazos', () => {
  const celdaAlta = 'Alta, Todas las categorías, Registrada';

  it('muestra la versión vigente con su tabla', async () => {
    renderizar(<PoliticaPlazos />);
    expect(await screen.findByText('Carlos Ramos')).toBeInTheDocument();
    expect(screen.getByText('08:00 – 12:00')).toBeInTheDocument();
    const tabla = screen.getByRole('table');
    expect(within(tabla).getAllByRole('row')).toHaveLength(4); // encabezado + 3 prioridades
    expect(within(tabla).getByRole('columnheader', { name: 'En atención' })).toBeInTheDocument();
    expect(within(tabla).getAllByText('Todas las categorías')).toHaveLength(3);
  });

  it('no guarda con datos inválidos y crea una versión nueva cuando son válidos', async () => {
    const spy = vi.spyOn(politicas, 'crear');
    renderizar(<PoliticaPlazos />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nueva versión' }));
    expect(screen.getByLabelText('Inicio de la mañana')).toHaveValue('08:00');
    expect(screen.getByLabelText(celdaAlta)).toHaveValue(2);
    expect(screen.getByText('Se crea una versión nueva; la anterior queda registrada')).toBeInTheDocument();

    const guardar = screen.getByRole('button', { name: 'Guardar versión' });
    fireEvent.change(screen.getByLabelText('Fin de la mañana'), { target: { value: '14:00' } });
    fireEvent.change(screen.getByLabelText(celdaAlta), { target: { value: '0' } });
    fireEvent.click(guardar);
    expect(screen.getByText('La mañana debe terminar antes de que empiece la tarde.')).toBeInTheDocument();
    expect(screen.getByText('Cada plazo debe ser un número entero de 1 o más.')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Fin de la mañana'), { target: { value: '12:30' } });
    fireEvent.change(screen.getByLabelText(celdaAlta), { target: { value: '3' } });
    fireEvent.click(guardar);

    expect(await screen.findByRole('status')).toHaveTextContent('Nueva versión de la política guardada.');
    expect(await screen.findByText('08:00 – 12:30')).toBeInTheDocument();
    const enviado = spy.mock.calls[0][0];
    expect(enviado).toMatchObject({ finManana: '12:30', inicioTarde: '13:00' });
    expect(enviado.plazos).toHaveLength(15);
    expect(enviado.plazos[0]).toEqual({ prioridadId: 1, estado: 'REGISTRADA', horasHabiles: 3 });
  });
});

describe('Feriados', () => {
  const lista = () => screen.findByRole('list', { name: 'Feriados' });

  it('lista por fecha en formato largo', async () => {
    renderizar(<Feriados />);
    const items = within(await lista()).getAllByRole('listitem');
    expect(items).toHaveLength(FERIADOS_PE.length);
    expect(items[0]).toHaveTextContent('Año Nuevo');
    expect(items[0]).toHaveTextContent(fechaLarga('2026-01-01'));
    expect(fechaLarga('2026-01-01')).toMatch(/jueves.*1 de enero de 2026/);
  });

  it('avisa si la fecha ya existe y no la envía', async () => {
    const spy = vi.spyOn(feriados, 'crear');
    renderizar(<Feriados />);
    await lista();
    fireEvent.change(screen.getByLabelText('Fecha *'), { target: { value: '2026-07-28' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Esa fecha ya está en el calendario: Fiestas Patrias.');
    expect(screen.getByRole('button', { name: 'Agregar' })).toBeDisabled();
    expect(spy).not.toHaveBeenCalled();
  });

  it('agrega enviando la lista completa y la usa en el cálculo de respaldo', async () => {
    const spy = vi.spyOn(feriados, 'crear');
    renderizar(<Feriados />);
    await lista();
    fireEvent.change(screen.getByLabelText('Fecha *'), { target: { value: '2026-11-30' } });
    fireEvent.change(screen.getByLabelText('Nombre *'), { target: { value: 'Día de prueba' } });
    expect(screen.getByLabelText('Nombre *')).toHaveAttribute('maxlength', '150');
    fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Feriado agregado.');
    expect(spy.mock.calls[0][0].feriados).toHaveLength(FERIADOS_PE.length + 1);
    expect(screen.getByText('Día de prueba')).toBeInTheDocument();
    expect(feriadosVigentes()).toContain('2026-11-30');
  });

  it('elimina solo después de confirmar', async () => {
    const spy = vi.spyOn(feriados, 'eliminar');
    renderizar(<Feriados />);
    await lista();
    fireEvent.click(screen.getByRole('button', { name: /^Eliminar Navidad/ }));
    expect(spy).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Eliminar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Feriado eliminado.');
    expect(spy).toHaveBeenCalledWith('2026-12-25');
    expect(screen.queryByText('Navidad')).not.toBeInTheDocument();
  });
});

describe('services de política y feriados (modo API)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('usa las rutas del contrato; 404 significa que aún no hay versión', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, opciones) => new Response(
      JSON.stringify(opciones.method === 'GET' ? { message: 'sin datos' } : { version: 2, feriados: [] }),
      { status: opciones.method === 'GET' ? 404 : 200, headers: { 'content-type': 'application/json' } },
    ));
    const apiPoliticas = await import('../services/politicas.js');
    const apiFeriados = await import('../services/feriados.js');

    expect(await apiPoliticas.consultar()).toBeNull();
    expect(fetchSpy.mock.calls.at(-1)[0]).toMatch(/\/api\/politicas$/);
    expect(await apiFeriados.consultar()).toMatchObject({ version: null, feriados: [] });

    await apiFeriados.eliminar('2026-12-25');
    expect(fetchSpy.mock.calls.at(-1)[0]).toMatch(/\/api\/feriados\/2026-12-25$/);
    expect(fetchSpy.mock.calls.at(-1)[1].method).toBe('DELETE');
  });
});
