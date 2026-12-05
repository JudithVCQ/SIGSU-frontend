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

    expect(await screen.findByText('Nueva versión de la política guardada.')).toBeInTheDocument();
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

describe('Política de plazos: política específica por categoría (RF-042)', () => {
  const abrir = async () => {
    renderizar(<PoliticaPlazos />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nueva versión' }));
    return screen.findByRole('button', { name: 'Agregar política por categoría' });
  };

  it('agrega un bloque con la categoría y las horas de cada prioridad y estado', async () => {
    fireEvent.click(await abrir());
    const bloque = screen.getByRole('group', { name: 'Política específica 1' });
    const select = within(bloque).getByLabelText('Categoría *');
    expect(within(select).getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Elige una categoría', 'Mantenimiento', 'Soporte informático', 'Infraestructura', 'Trámites']);
    // 3 prioridades × 5 estados, con las horas generales para ajustar
    expect(within(bloque).getAllByRole('spinbutton')).toHaveLength(15);
    expect(within(bloque).getByLabelText('Alta, categoría sin elegir (1), Registrada')).toHaveValue(2);
  });

  it('exige elegir la categoría y completar todas las horas', async () => {
    const spy = vi.spyOn(politicas, 'crear');
    fireEvent.click(await abrir());
    const bloque = screen.getByRole('group', { name: 'Política específica 1' });
    fireEvent.change(within(bloque).getByLabelText('Alta, categoría sin elegir (1), Asignada'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar versión' }));
    expect(within(bloque).getByText('Elige la categoría.')).toBeInTheDocument();
    expect(screen.getByText('Cada plazo debe ser un número entero de 1 o más.')).toBeInTheDocument();
    expect(within(bloque).getByLabelText('Alta, categoría sin elegir (1), Asignada')).toHaveAttribute('aria-invalid', 'true');
    expect(spy).not.toHaveBeenCalled();
  });

  it('envía los plazos de la categoría con su categoriaId y la muestra en la versión nueva', async () => {
    const spy = vi.spyOn(politicas, 'crear');
    fireEvent.click(await abrir());
    const bloque = screen.getByRole('group', { name: 'Política específica 1' });
    fireEvent.change(within(bloque).getByLabelText('Categoría *'), { target: { value: '2' } });
    expect(screen.getByRole('group', { name: 'Política específica 1: Soporte informático' })).toBeInTheDocument();
    fireEvent.change(within(bloque).getByLabelText('Alta, Soporte informático, Registrada'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar versión' }));

    expect(await screen.findByText('Nueva versión de la política guardada.')).toBeInTheDocument();
    const { plazos } = spy.mock.calls[0][0];
    expect(plazos).toHaveLength(30); // 15 generales + 15 de la categoría
    const deCategoria = plazos.filter((p) => p.categoriaId === 2);
    expect(deCategoria).toHaveLength(15);
    expect(deCategoria[0]).toEqual({ prioridadId: 1, categoriaId: 2, estado: 'REGISTRADA', horasHabiles: 1 });
    expect(plazos.filter((p) => p.categoriaId == null)).toHaveLength(15);
    expect(plazos.slice(0, 15).every((p) => !('categoriaId' in p))).toBe(true);

    // La versión vigente muestra las filas de la categoría
    const tabla = await screen.findByRole('table');
    expect(within(tabla).getAllByText('Soporte informático')).toHaveLength(3);
  });

  it('no ofrece dos veces la misma categoría y permite quitar el bloque', async () => {
    const agregar = await abrir();
    fireEvent.click(agregar);
    fireEvent.change(within(screen.getByRole('group', { name: 'Política específica 1' })).getByLabelText('Categoría *'), { target: { value: '1' } });
    fireEvent.click(agregar);
    const segundo = screen.getByRole('group', { name: 'Política específica 2' });
    expect(within(within(segundo).getByLabelText('Categoría *')).queryByRole('option', { name: 'Mantenimiento' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Quitar la política específica 2' }));
    expect(screen.queryByRole('group', { name: /Política específica 2/ })).not.toBeInTheDocument();
  });

  it('si fallan las categorías, avisa con reintento sin bloquear la versión general', async () => {
    vi.spyOn(politicas, 'categoriasDisponibles').mockRejectedValueOnce(new Error('Sin conexión'));
    renderizar(<PoliticaPlazos />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nueva versión' }));
    expect(await screen.findByText(/No pudimos cargar las categorías/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar versión' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /Reintentar/ }));
    expect(await screen.findByRole('button', { name: 'Agregar política por categoría' })).toBeInTheDocument();
  });
});

describe('services/politicas (modo API): categorías', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('categoriasDisponibles usa GET /api/categorias y deja solo las activas', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(
      JSON.stringify([{ id: 1, codigo: 'MANT', nombre: 'Mantenimiento', activo: true }, { id: 2, nombre: 'Vieja', activo: false }]),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const api = await import('../services/politicas.js');
    expect((await api.categoriasDisponibles()).map((c) => c.nombre)).toEqual(['Mantenimiento']);
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/api\/categorias$/);
  });
});
