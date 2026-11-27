// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PlazoSolicitud from '../components/PlazoSolicitud';
import { calcularLimiteClasificacion } from '../utils/plazoSolicitud';

// Instantes en hora de Lima (UTC-5): las pruebas no dependen de la zona del equipo.
const lima = (fecha, hora) => new Date(`${fecha}T${hora}:00-05:00`);
const ahora = lima('2026-11-24', '10:00'); // martes

describe('PlazoSolicitud (RN-011 a RN-014)', () => {
  it('REGISTRADA: revisión inicial = registro + 4 h hábiles (MEDIA)', () => {
    // lunes 23 nov 16:00 + 4 h → martes 24 nov 11:00
    render(<PlazoSolicitud solicitud={{ estadoApi: 'REGISTRADA', creadoEn: lima('2026-11-23', '16:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Revisión inicial hasta .*\(hora de Lima\)$/);
    expect(frase.textContent).toMatch(/24 nov\.? 2026/);
    expect(frase.textContent).toMatch(/11:00/);
    expect(screen.getByText('Vence en 1 h')).toBeInTheDocument();
  });

  it('clasificada: usa fechaLimite del backend sin la nota de cálculo', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA', prioridad: 'Alta', creadoEn: lima('2026-11-20', '09:00'), fechaLimite: lima('2026-11-26', '17:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Resolución hasta .*\(hora de Lima\)$/);
    expect(frase.textContent).toMatch(/26 nov\.? 2026/);
    expect(screen.queryByText(/política de plazos/)).not.toBeInTheDocument();
  });

  it('clasificada sin fechaLimite: calcula con RN-012 y lo rotula', () => {
    // ALTA = 16 h hábiles: lunes 23 nov 08:00 → martes 24 nov 17:00
    render(<PlazoSolicitud solicitud={{ estado: 'En evaluación', prioridad: 'Alta', creadoEn: lima('2026-11-23', '08:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Resolución hasta/);
    expect(frase.textContent).toMatch(/24 nov\.? 2026/);
    expect(frase.textContent).toMatch(/5:00/);
    expect(screen.getByText('Calculado según la política de plazos')).toBeInTheDocument();
  });

  it('vencida: muestra el texto "Plazo vencido"', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'EN_ATENCION', prioridad: 'Alta', fechaLimite: lima('2026-11-23', '17:00') }} ahora={ahora} />);
    expect(screen.getByText('Plazo vencido')).toBeInTheDocument();
  });

  it('prioridad sin plazo definido: "Plazo no definido"', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA', prioridad: 'Urgente', creadoEn: lima('2026-11-23', '08:00') }} ahora={ahora} />);
    expect(screen.getByText('Plazo no definido')).toBeInTheDocument();
  });

  it('RESUELTA: muestra el tiempo real en horas hábiles, sin cuenta regresiva', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'RESUELTA', prioridad: 'Media', creadoEn: lima('2026-11-23', '16:00'), resueltaEn: lima('2026-11-24', '09:30') }} ahora={ahora} />);
    expect(screen.getByText('Tiempo real de resolución: 2,5 h hábiles')).toBeInTheDocument();
    expect(screen.queryByText(/Vence|Plazo vencido/)).not.toBeInTheDocument();
  });

  it('sin fecha de registro ni fechaLimite: no renderiza nada o usa el fallback', () => {
    const { container } = render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA' }} ahora={ahora} />);
    expect(container).toBeEmptyDOMElement();
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA' }} variant="inline" fallback="—" ahora={ahora} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('variante inline: fecha en hora de Lima y texto', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA', fechaLimite: lima('2026-11-24', '15:00') }} variant="inline" ahora={ahora} />);
    expect(screen.getByText(/^24 nov\.? 2026.*\(hora de Lima\)$/)).toBeInTheDocument();
    expect(screen.getByText('Vence en 5 h')).toBeInTheDocument();
  });
});

describe('calcularLimiteClasificacion (RN-012, RN-013)', () => {
  const creadoEn = lima('2026-11-23', '08:00');

  it('calcula el límite desde el registro según la prioridad', () => {
    expect(calcularLimiteClasificacion({ creadoEn }, { codigo: 'ALTA' }).fecha).toEqual(lima('2026-11-24', '17:00'));
    expect(calcularLimiteClasificacion({ creadoEn }, { codigo: 'MEDIA' }).fecha).toEqual(lima('2026-11-27', '17:00'));
  });

  it('una reclasificación solo puede adelantar el límite', () => {
    const actualMedia = lima('2026-11-27', '17:00');
    // MEDIA → ALTA: el nuevo es anterior, se envía el nuevo
    const aAlta = calcularLimiteClasificacion({ creadoEn, fechaLimite: actualMedia }, { codigo: 'ALTA' });
    expect(aAlta.fecha).toEqual(lima('2026-11-24', '17:00'));
    expect(aAlta.conservaActual).toBe(false);
    // MEDIA → BAJA: el nuevo sería posterior, se conserva el actual
    const aBaja = calcularLimiteClasificacion({ creadoEn, fechaLimite: actualMedia }, { codigo: 'BAJA' });
    expect(aBaja.fecha).toEqual(actualMedia);
    expect(aBaja.conservaActual).toBe(true);
  });

  it('prioridad sin plazo: sin límite nuevo (conserva el actual si existe)', () => {
    expect(calcularLimiteClasificacion({ creadoEn }, { codigo: 'URGENTE' })).toEqual({ fecha: null, motivo: 'no-definido', conservaActual: false });
    const actual = lima('2026-11-25', '12:00');
    expect(calcularLimiteClasificacion({ creadoEn, fechaLimite: actual }, { codigo: 'URGENTE' }).fecha).toEqual(actual);
  });
});
