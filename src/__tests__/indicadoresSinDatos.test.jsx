// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { baseResueltas, textoPorcentajeResuelto, textoTiempoPromedio } from '../utils/indicadoresDashboard';
import { mapDashboard } from '../services/mappers.js';

const kpi = (rotulo) => screen.getByText(rotulo).previousSibling;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('RF-032: porcentaje resuelto', () => {
  it('la base es total menos duplicadas (sin duplicadas informadas, el total)', () => {
    expect(baseResueltas({ total: 10, duplicadas: 3 })).toBe(7);
    expect(baseResueltas({ total: 10, duplicadas: null })).toBe(10);
    expect(baseResueltas({})).toBe(0);
  });

  it('"Sin datos" si no hay solicitudes válidas en el denominador', () => {
    expect(textoPorcentajeResuelto({ total: 0, duplicadas: 0, porcentajeResuelto: 0 })).toBe('Sin datos');
    expect(textoPorcentajeResuelto({ total: 2, duplicadas: 2, porcentajeResuelto: 0 })).toBe('Sin datos');
    expect(textoPorcentajeResuelto({ total: 0, porcentajeResuelto: null })).toBe('Sin datos');
  });

  it('"Sin datos" si el backend envía null aunque haya base', () => {
    expect(textoPorcentajeResuelto({ total: 5, duplicadas: 0, porcentajeResuelto: null })).toBe('Sin datos');
  });

  it('con base válida muestra el porcentaje, también 0 %', () => {
    expect(textoPorcentajeResuelto({ total: 7, duplicadas: 0, porcentajeResuelto: 42.857 })).toBe('42,9 %');
    expect(textoPorcentajeResuelto({ total: 4, duplicadas: 1, porcentajeResuelto: 0 })).toBe('0 %');
  });
});

describe('RF-033: tiempo promedio de atención', () => {
  it('"Sin datos" si no hay casos atendidos, aunque el backend envíe 0', () => {
    expect(textoTiempoPromedio({ atendidas: 0, tiempoPromedioAtencionHoras: 0 })).toBe('Sin datos');
    expect(textoTiempoPromedio({ atendidas: 0, tiempoPromedioAtencionHoras: 5 })).toBe('Sin datos');
    expect(textoTiempoPromedio({})).toBe('Sin datos');
  });

  it('"Sin datos" si el backend envía null', () => {
    expect(textoTiempoPromedio({ atendidas: 3, tiempoPromedioAtencionHoras: null })).toBe('Sin datos');
  });

  it('con casos atendidos muestra las horas hábiles', () => {
    expect(textoTiempoPromedio({ atendidas: 3, tiempoPromedioAtencionHoras: 4 })).toBe('4,0 h hábiles');
  });
});

describe('mapDashboard', () => {
  it('no convierte en 0 un porcentaje que no llega', () => {
    expect(mapDashboard({ total: 0 }).porcentajeResuelto).toBeNull();
    expect(mapDashboard({ total: 0 }).tiempoPromedioAtencionHoras).toBeNull();
  });
});

describe('SupervisorDashboard con un filtro sin datos', () => {
  it('modo mocks: porcentaje y tiempo promedio dicen "Sin datos"', async () => {
    vi.resetModules();
    const auth = await import('../hooks/useAuth');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
    const { default: Dashboard } = await import('../dashboard/SupervisorDashboard');
    const { container } = render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await screen.findByText('Porcentaje resuelto');

    const [desde] = container.querySelectorAll('.dashboard-filtros input[type="date"]');
    fireEvent.change(desde, { target: { value: '2099-01-01' } });
    expect(kpi('Solicitudes totales')).toHaveTextContent('0');
    expect(kpi('Porcentaje resuelto')).toHaveTextContent('Sin datos');
    expect(kpi('Tiempo promedio de atención')).toHaveTextContent('Sin datos');
    expect(screen.queryByText('0 %')).not.toBeInTheDocument();
    expect(screen.queryByText('0,0 h hábiles')).not.toBeInTheDocument();
  });

  async function dashboardApi(respuesta) {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const auth = await import('../hooks/useAuth');
    const dashboard = await import('../services/dashboard.js');
    const solicitudes = await import('../services/solicitudes.js');
    const catalogos = await import('../services/catalogos.js');
    const mappers = await import('../services/mappers.js');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
    vi.spyOn(dashboard, 'getDashboard').mockResolvedValue(mappers.mapDashboard(respuesta));
    vi.spyOn(solicitudes, 'getSolicitudes').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getCategorias').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getPrioridades').mockResolvedValue([]);
    const { default: Dashboard } = await import('../dashboard/SupervisorDashboard');
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    await screen.findByText('Porcentaje resuelto');
  }

  it('modo API: el backend envía ceros sin datos → "Sin datos" en ambos', async () => {
    await dashboardApi({
      total: 0, pendientes: 0, atendidas: 0, vencidas: 0, duplicadas: 0,
      porcentajeResuelto: 0, tiempoPromedioAtencionHoras: 0,
    });
    expect(kpi('Porcentaje resuelto')).toHaveTextContent('Sin datos');
    expect(kpi('Tiempo promedio de atención')).toHaveTextContent('Sin datos');
  });

  it('modo API: todas duplicadas → porcentaje "Sin datos"; tiempo null → "Sin datos"', async () => {
    await dashboardApi({
      total: 2, atendidas: 0, duplicadas: 2, porcentajeResuelto: 0, tiempoPromedioAtencionHoras: null,
    });
    expect(kpi('Porcentaje resuelto')).toHaveTextContent('Sin datos');
    expect(kpi('Tiempo promedio de atención')).toHaveTextContent('Sin datos');
  });

  it('modo API: con datos muestra los valores', async () => {
    await dashboardApi({
      total: 8, atendidas: 3, duplicadas: 1, porcentajeResuelto: 42.857, tiempoPromedioAtencionHoras: 6.5,
    });
    expect(kpi('Porcentaje resuelto')).toHaveTextContent('42,9 %');
    expect(kpi('Tiempo promedio de atención')).toHaveTextContent('6,5 h hábiles');
  });
});
