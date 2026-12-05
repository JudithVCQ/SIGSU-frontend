// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BottomNav from '../components/BottomNav';
import RequestTable from '../components/RequestTable';
import ActividadSolicitud, { construirActividad } from '../components/ActividadSolicitud';

describe('BottomNav', () => {
  it('no incluye "Salir": cerrar sesión queda en el drawer y el bloque de usuario', () => {
    render(
      <MemoryRouter>
        <BottomNav items={[{ to: '/supervisor', label: 'Inicio', icon: 'home' }]} />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Navegación móvil' });
    expect(within(nav).getByRole('link', { name: 'Inicio' })).toBeInTheDocument();
    expect(within(nav).queryByText('Salir')).not.toBeInTheDocument();
    expect(within(nav).queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument();
  });
});

describe('RequestTable (lista del supervisor)', () => {
  const filas = [
    { codigo: 'SOL-1', titulo: 'Sin clasificar', estado: 'Registrada', categoria: '', prioridad: '' },
    { codigo: 'SOL-2', titulo: 'Duplicada', estado: 'Cerrada', tipoCierre: 'DUPLICADA', categoria: 'TI', prioridad: 'Alta' },
    { codigo: 'SOL-3', titulo: 'Cerrada normal', estado: 'Cerrada', tipoCierre: 'RESUELTA', categoria: 'TI', prioridad: 'Baja' },
  ];

  const filaDe = (codigo) => screen.getAllByRole('row').find((tr) => tr.textContent.includes(codigo));

  it('usa "Sin clasificar" en Categoría y Prioridad cuando falta el dato', () => {
    render(<RequestTable requests={filas} />);
    expect(within(filaDe('SOL-1')).getAllByText('Sin clasificar', { selector: '.sin-clasificar' })).toHaveLength(2);
  });

  it('muestra "Cerrada · Duplicada" si tipoCierre es DUPLICADA, con el estilo de Cerrada', () => {
    render(<RequestTable requests={filas} />);
    const badge = within(filaDe('SOL-2')).getByText('Cerrada · Duplicada');
    expect(badge).toHaveClass('badge', 'badge-cerrada');
    expect(within(filaDe('SOL-3')).getByText('Cerrada')).toBeInTheDocument();
    expect(within(filaDe('SOL-3')).queryByText(/Duplicada/)).not.toBeInTheDocument();
  });
});

describe('Trazabilidad en la actividad', () => {
  const solicitud = { solicitante: 'Camila Rojas', creadoEn: new Date('2026-11-01T10:00:00Z') };
  const renderHistorial = (historial) =>
    render(<ActividadSolicitud eventos={construirActividad({ solicitud, historial })} />);

  it('muestra el actor y, en otra línea, la observación', () => {
    renderHistorial([{ id: 1, estadoOrigen: 'Asignada', estadoDestino: 'En atención', actorNombre: 'Diego Morales', observacion: 'Inicio de labores', cambiadoEn: new Date('2026-11-02T10:00:00Z') }]);
    const actor = screen.getByText('Registrado por Diego Morales');
    const obs = screen.getByText('Inicio de labores');
    expect(actor).not.toBe(obs);
    expect(actor.tagName).toBe('P');
    expect(obs.tagName).toBe('P');
  });

  it('sin actor muestra solo la observación', () => {
    renderHistorial([{ id: 2, estadoOrigen: 'Registrada', estadoDestino: 'En evaluación', observacion: 'Solicitud clasificada', cambiadoEn: new Date('2026-11-02T10:00:00Z') }]);
    expect(screen.getByText('Solicitud clasificada')).toBeInTheDocument();
    expect(screen.queryByText(/^Registrado por/)).not.toBeInTheDocument();
  });

  it('acepta el alias cambiadoPor si no llega actorNombre', () => {
    renderHistorial([{ id: 3, estadoOrigen: 'En atención', estadoDestino: 'Resuelta', cambiadoPor: 'Diego', cambiadoEn: new Date('2026-11-02T10:00:00Z') }]);
    expect(screen.getByText('Registrado por Diego')).toBeInTheDocument();
  });
});
