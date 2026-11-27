// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PlazoSolicitud from '../components/PlazoSolicitud';

// Instantes en UTC; Lima es UTC-5 todo el año. Las pruebas no dependen de la zona del equipo.
const ahora = new Date('2026-11-13T15:00:00Z'); // 13 nov 2026, 10:00 en Lima
const finDelDiaLima = (d) => `2026-11-${String(d + 1).padStart(2, '0')}T04:59:59Z`; // d nov, 23:59:59 Lima

describe('PlazoSolicitud', () => {
  it('muestra fecha y hora en Lima, "(hora de Lima)" y los días restantes', () => {
    render(<PlazoSolicitud solicitud={{ fechaLimite: finDelDiaLima(15), estadoApi: 'ASIGNADA' }} ahora={ahora} />);
    expect(screen.getByText('Fecha límite')).toBeInTheDocument();
    const fecha = screen.getByText(/\(hora de Lima\)$/);
    expect(fecha.textContent).toMatch(/^15 nov\.? 2026/);
    expect(fecha.textContent).toMatch(/11:59/);
    expect(screen.getByText('Vence en 2 días')).toBeInTheDocument();
    expect(screen.queryByText('Vencida')).not.toBeInTheDocument();
  });

  it('convierte la hora a America/Lima (UTC-5)', () => {
    // 14 nov 03:00 UTC = 13 nov 22:00 en Lima
    render(<PlazoSolicitud solicitud={{ fechaLimite: '2026-11-14T03:00:00Z', estadoApi: 'ASIGNADA' }} ahora={ahora} />);
    const fecha = screen.getByText(/\(hora de Lima\)$/);
    expect(fecha.textContent).toMatch(/^13 nov\.? 2026/);
    expect(fecha.textContent).toMatch(/10:00/);
    expect(fecha.textContent).toMatch(/p\.\s?m\./);
  });

  it('con menos de 24 h muestra "Vence en X h"', () => {
    render(<PlazoSolicitud solicitud={{ fechaLimite: '2026-11-13T22:30:00Z', estadoApi: 'EN_ATENCION' }} ahora={ahora} />);
    expect(screen.getByText('Vence en 7 h')).toBeInTheDocument();
  });

  it('vencida: mantiene el texto "Vencida hace ..." y el badge', () => {
    render(<PlazoSolicitud solicitud={{ fechaLimite: finDelDiaLima(10), estadoApi: 'EN_ATENCION' }} ahora={ahora} />);
    expect(screen.getByText('Vencida hace 3 días')).toBeInTheDocument();
    expect(screen.getByText('Vencida')).toBeInTheDocument();
  });

  it('en una solicitud resuelta muestra solo la fecha, sin cuenta regresiva', () => {
    render(<PlazoSolicitud solicitud={{ fechaLimite: finDelDiaLima(10), estado: 'Resuelta' }} ahora={ahora} />);
    expect(screen.getByText(/^10 nov\.? 2026.*\(hora de Lima\)$/)).toBeInTheDocument();
    expect(screen.queryByText(/Vence|Vencida/)).not.toBeInTheDocument();
  });

  it('no renderiza nada si la solicitud no tiene fecha límite', () => {
    const { container } = render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA' }} ahora={ahora} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renderiza el fallback en la variante inline sin fecha límite', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA' }} variant="inline" fallback="—" ahora={ahora} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('variante inline muestra fecha con hora de Lima y texto', () => {
    render(<PlazoSolicitud solicitud={{ fechaLimite: finDelDiaLima(13), estadoApi: 'ASIGNADA' }} variant="inline" ahora={ahora} />);
    expect(screen.getByText(/^13 nov\.? 2026.*\(hora de Lima\)$/)).toBeInTheDocument();
    expect(screen.getByText('Vence en 13 h')).toBeInTheDocument();
  });
});
