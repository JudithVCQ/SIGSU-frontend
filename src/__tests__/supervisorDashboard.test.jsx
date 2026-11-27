// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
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
    expect(await screen.findByText('4,3 / 5')).toBeInTheDocument();
    expect(screen.getByText('Participación: 4 de 5 (80 %)')).toBeInTheDocument();
  });

  it('calificación: "Sin calificaciones" cuando no hay notas', async () => {
    vi.spyOn(calificacionesService, 'getResumenCalificaciones')
      .mockResolvedValue({ promedio: null, total: 0, porTecnico: [] });
    renderDashboard();
    expect(await screen.findByText('Sin calificaciones')).toBeInTheDocument();
    expect(screen.getByText('Participación: 0 de 5 (0 %)')).toBeInTheDocument();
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
