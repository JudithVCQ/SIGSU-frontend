// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { getSolicitudesMock } from '../mocks/solicitudes';
import { MemoryRouter } from 'react-router-dom';
import * as authHook from '../hooks/useAuth';
import * as calificacionesService from '../services/calificaciones.js';
import SupervisorDashboard from '../dashboard/SupervisorDashboard';

function renderDashboard() {
  vi.spyOn(authHook, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
  return render(
    <MemoryRouter>
      <SupervisorDashboard />
    </MemoryRouter>,
  );
}

describe('SupervisorDashboard', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('no muestra comparativos fijos que no vienen del backend', async () => {
    renderDashboard();
    expect(await screen.findByText('Solicitudes totales')).toBeInTheDocument();
    expect(screen.queryByText(/\+12%/)).not.toBeInTheDocument();
    expect(screen.queryByText(/vs\. período anterior/)).not.toBeInTheDocument();
  });

  it('calificación: promedio con coma decimal y participación sobre las atendidas', async () => {
    // Mocks: notas 5, 4, 3, 5 → 4,25; atendidas (Resuelta + Cerrada) = 5
    renderDashboard();
    expect(await screen.findByText('4,3/5')).toBeInTheDocument();
    expect(screen.getByText('Participación: 4 de 5 (80 %)')).toBeInTheDocument();
  });

  it('calificación: "Sin calificaciones" cuando no hay notas', async () => {
    vi.spyOn(calificacionesService, 'getResumenCalificaciones')
      .mockResolvedValue({ promedio: null, total: 0, porTecnico: [] });
    renderDashboard();
    // En la tarjeta del promedio y en la de calificación por técnico
    expect(await screen.findAllByText('Sin calificaciones')).toHaveLength(2);
    expect(screen.getByText('Participación: 0 de 5 (0 %)')).toBeInTheDocument();
  });

  const panel = (nombre) => screen.getByRole('region', { name: nombre });
  const filas = (nombre) => [...panel(nombre).querySelectorAll('.work-row')].map((f) => f.textContent);
  const kpi = (rotulo) => screen.getByText(rotulo).previousSibling;

  it('calificación por técnico: promedio "4,5/5" y cantidad, ordenada y filtrada', async () => {
    renderDashboard();
    await within(panel('Calificación por técnico')).findByText('Diego Morales');
    expect(filas('Calificación por técnico')).toEqual([
      'Diego Morales4,5/5 · 2 calificaciones',
      'Carlos Peña4,0/5 · 2 calificaciones',
    ]);

    // Filtro de prioridad Alta: solo queda la calificada de SIG-00102 (Carlos Peña, 3)
    fireEvent.change(screen.getByRole('combobox', { name: 'Prioridad' }), { target: { value: 'Alta' } });
    expect(await within(panel('Calificación por técnico')).findByText('3,0/5', { exact: false })).toBeInTheDocument();
    expect(filas('Calificación por técnico')).toEqual(['Carlos Peña3,0/5 · 1 calificación']);
    expect(screen.getByText('3,0/5')).toBeInTheDocument();
  });

  it('muestra el tiempo promedio de atención y las distribuciones por prioridad y responsable', async () => {
    renderDashboard();
    expect(await screen.findByText('Tiempo promedio de atención')).toBeInTheDocument();
    expect(kpi('Tiempo promedio de atención')).toHaveTextContent('4,0 h hábiles');

    const activas = getSolicitudesMock().filter((s) => !['Resuelta', 'Cerrada'].includes(s.estado));
    const total = (clave, valor) => activas.filter((s) => (s[clave] || '') === valor).length;
    expect(filas('Distribución por prioridad')).toContain(`Alta${total('prioridad', 'Alta')}`);
    expect(filas('Distribución por prioridad')).toContain(`Sin clasificar${total('prioridad', '')}`);
    expect(filas('Distribución por responsable')).toContain(`Diego Morales${total('responsable', 'Diego Morales')}`);
    expect(panel('Carga por categoría')).toBeInTheDocument();
  });

  it('sin casos atendidos el tiempo promedio es "Sin datos"', async () => {
    const { container } = renderDashboard();
    await screen.findByText('Tiempo promedio de atención');
    const [desde] = container.querySelectorAll('.dashboard-filtros input[type="date"]');
    fireEvent.change(desde, { target: { value: '2099-01-01' } });
    expect(kpi('Tiempo promedio de atención')).toHaveTextContent('Sin datos');
  });

  it('filtros: por prioridad recalcula el total y "Limpiar filtros" lo restablece', async () => {
    renderDashboard();
    expect(await screen.findByText('128')).toBeInTheDocument();
    const altas = getSolicitudesMock().filter((s) => s.prioridad === 'Alta').length;

    fireEvent.change(screen.getByRole('combobox', { name: 'Prioridad' }), { target: { value: 'Alta' } });
    const totalKpi = screen.getByText('Solicitudes totales').previousSibling;
    expect(totalKpi).toHaveTextContent(String(altas));

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByText('128')).toBeInTheDocument();
  });

  it('filtros: avisa si "Desde" es posterior a "Hasta"', async () => {
    const { container } = renderDashboard();
    await screen.findByText('Solicitudes totales');
    const [desde, hasta] = container.querySelectorAll('.dashboard-filtros input[type="date"]');
    fireEvent.change(desde, { target: { value: '2026-11-20' } });
    fireEvent.change(hasta, { target: { value: '2026-11-10' } });
    expect(screen.getByRole('alert')).toHaveTextContent('no puede ser posterior');
  });

  it('saluda según la hora local', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 13, 20, 30));
    renderDashboard();
    expect(await screen.findByRole('heading', { name: 'Buenas noches, Ana' })).toBeInTheDocument();
  });
});

describe('SupervisorDashboard: duplicadas (RF-028)', () => {
  const kpi = (rotulo) => screen.getByText(rotulo).previousSibling;
  let original;

  afterEach(() => {
    if (original) Object.assign(getSolicitudesMock().find((s) => s.codigo === 'SIG-00109'), original);
    original = null;
    vi.restoreAllMocks();
  });

  it('muestra la tarjeta "Duplicadas" y la grilla de siete no deja ninguna sola', async () => {
    const s = getSolicitudesMock().find((x) => x.codigo === 'SIG-00109');
    original = { tipoCierre: s.tipoCierre };
    s.tipoCierre = 'DUPLICADA';
    const { container } = renderDashboard();
    expect(await screen.findByText('Duplicadas')).toBeInTheDocument();
    expect(kpi('Duplicadas')).toHaveTextContent('1');
    // Siete tarjetas (con calificación): clase con su propia distribución
    const grilla = container.querySelector('.kpi-grid');
    expect(grilla).toHaveClass('kpi-siete');
    expect(grilla.children).toHaveLength(7);
  });

  it('con la API, el campo duplicadas se mapea y sin él la tarjeta se oculta', async () => {
    const { mapDashboard } = await import('../services/mappers.js');
    expect(mapDashboard({ duplicadas: 3 }).duplicadas).toBe(3);
    expect(mapDashboard({}).duplicadas).toBeNull();
  });
});

describe('SupervisorDashboard (API): porcentaje resuelto', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('usa coma decimal y espacio antes del signo, como la participación ("42,9 %")', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const auth = await import('../hooks/useAuth');
    const dashboard = await import('../services/dashboard.js');
    const solicitudes = await import('../services/solicitudes.js');
    const catalogos = await import('../services/catalogos.js');
    const { mapDashboard } = await import('../services/mappers.js');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
    vi.spyOn(dashboard, 'getDashboard').mockResolvedValue(mapDashboard({
      total: 7, atendidas: 3, vencidas: 0, porcentajeResuelto: 42.857142857142854,
    }));
    vi.spyOn(solicitudes, 'getSolicitudes').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getCategorias').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getPrioridades').mockResolvedValue([]);
    const { default: Dashboard } = await import('../dashboard/SupervisorDashboard');
    render(<MemoryRouter><Dashboard /></MemoryRouter>);

    const rotulo = await screen.findByText('Porcentaje resuelto');
    expect(rotulo.previousSibling).toHaveTextContent('42,9 %');
    expect(screen.queryByText('42.9%')).not.toBeInTheDocument();
  });
});
