// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import * as authHook from '../hooks/useAuth';
import BandejaSolicitudes from '../solicitudes/BandejaSolicitudes';
import SolicitudesSolicitantePanel from '../components/SolicitudesSolicitantePanel';
import { nombreConVinculo } from '../utils/nombreConVinculo';
import { mapDashboard } from '../services/mappers.js';
import { describirParticipacion, textoHorasHabiles } from '../utils/formatoCalificacion';

function renderizar(vista) {
  vi.spyOn(authHook, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana', rol: 'SUPERVISOR' } });
  return render(<MemoryRouter>{vista}</MemoryRouter>);
}

afterEach(() => vi.restoreAllMocks());

describe('Vínculo del solicitante', () => {
  it('sin dato muestra "Sin especificar"', () => {
    expect(nombreConVinculo('Camila Rojas', 'Estudiante')).toBe('Camila Rojas (Estudiante)');
    expect(nombreConVinculo('Camila Rojas', '')).toBe('Camila Rojas (Sin especificar)');
    expect(nombreConVinculo('', 'Estudiante')).toBe('');

    renderizar(<SolicitudesSolicitantePanel solicitanteId={999} solicitanteNombre="Rosa Paz" />);
    expect(screen.getByText('Rosa Paz (Sin especificar)')).toBeInTheDocument();
  });
});

describe('Indicadores de DashboardResponse', () => {
  const respuesta = {
    atendidas: 9, tiempoPromedioAtencionHoras: 6.25,
    calificacionPromedio: 4.5, totalCalificaciones: 3, totalAtendidas: 8, totalCalificadas: 3,
    porcentajeParticipacion: 37.5,
    calificacionPorResponsable: [{ tecnicoId: 1, tecnicoNombre: 'Ana', totalCalificaciones: 3, promedio: 4.5 }],
  };

  it('mapea la calificación y la participación que calcula el backend', () => {
    const d = mapDashboard(respuesta);
    expect(d.tiempoPromedioAtencionHoras).toBe(6.25);
    expect(d.calificaciones).toEqual({
      promedio: 4.5, total: 3, calificadas: 3, atendidas: 8, participacion: 37.5,
      porTecnico: [{ responsable: 'Ana', promedio: 4.5, total: 3 }],
    });
    expect(describirParticipacion(3, 8, 37.5)).toBe('3 de 8 (38 %)');
    expect(describirParticipacion(3, 8, null)).toBe('3 de 8 (38 %)');
  });

  it('tiempo promedio: horas con coma, o "Sin datos" si viene null', () => {
    expect(textoHorasHabiles(6.25)).toBe('6,3 h hábiles');
    expect(mapDashboard({ tiempoPromedioAtencionHoras: null }).tiempoPromedioAtencionHoras).toBeNull();
    expect(textoHorasHabiles(null)).toBe('Sin datos');
  });
});

describe('Bandeja: filtro por responsable', () => {
  const aparece = (codigo) => screen.queryAllByText(codigo).length > 0;
  const elegir = (valor) => fireEvent.change(
    screen.getByRole('combobox', { name: 'Responsable' }), { target: { value: valor } },
  );

  it('ofrece los técnicos y "Sin asignar", y filtra la lista', () => {
    renderizar(<BandejaSolicitudes />);
    const opciones = [...screen.getByRole('combobox', { name: 'Responsable' }).options].map((o) => o.text);
    expect(opciones).toEqual(['Todos los responsables', 'Sin asignar', 'Diego Morales', 'Laura Díaz', 'Carlos Peña']);

    elegir('sin');
    expect(aparece('SIG-00133')).toBe(true);
    expect(aparece('SIG-00131')).toBe(false);

    elegir('Laura Díaz');
    expect(aparece('SIG-00127')).toBe(true);
    expect(aparece('SIG-00133')).toBe(false);
  });

  it('el menú "⋯" ya no repite "Ver detalle"', () => {
    renderizar(<BandejaSolicitudes />);
    expect(screen.queryByRole('button', { name: /^Más acciones/ })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Ver detalle de SIG-00133' }).length).toBeGreaterThan(0);
  });
});

describe('Bandeja en modo API: parámetros del filtro por responsable', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('envía responsableId o sinAsignar a GET /api/solicitudes', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => new Response(
      JSON.stringify(String(url).includes('/usuarios/tecnicos') ? [{ id: 7, nombres: 'Rita', apellidos: 'Soto' }] : []),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    // Módulos nuevos tras resetModules: React, router y useAuth deben salir de la misma carga
    const React_ = await import('react');
    const rtl = await import('@testing-library/react');
    const router = await import('react-router-dom');
    const { default: Bandeja } = await import('../solicitudes/BandejaSolicitudes');

    const vista = rtl.render(React_.createElement(router.MemoryRouter, null, React_.createElement(Bandeja)));
    await vista.findByRole('option', { name: /Rita/ });
    await vista.findByText('Aún no hay solicitudes');

    const select = vista.getByRole('combobox', { name: 'Responsable' });
    const ultima = () => String(fetchSpy.mock.calls.filter(([url]) => String(url).includes('/api/solicitudes')).at(-1)[0]);

    rtl.fireEvent.change(select, { target: { value: '7' } });
    await rtl.waitFor(() => expect(ultima()).toContain('responsableId=7'));
    expect(ultima()).not.toContain('sinAsignar');

    await vista.findByText('Aún no hay solicitudes');
    rtl.fireEvent.change(vista.getByRole('combobox', { name: 'Responsable' }), { target: { value: 'sin' } });
    await rtl.waitFor(() => expect(ultima()).toContain('sinAsignar=true'));
    expect(ultima()).not.toContain('responsableId');
    vista.unmount();
  });
});
