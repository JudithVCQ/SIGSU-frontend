// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import PlazoSolicitud from '../components/PlazoSolicitud';
import { estimarLimiteClasificacion, solicitudVencida, limiteResolucion } from '../utils/plazoSolicitud';

// Instantes en hora de Lima (UTC-5): las pruebas no dependen de la zona del equipo.
const lima = (fecha, hora) => new Date(`${fecha}T${hora}:00-05:00`);
const ahora = lima('2026-11-24', '10:00'); // martes
const NOTA = 'Calculado según la política de plazos';

describe('PlazoSolicitud (RN-011 a RN-014)', () => {
  it('REGISTRADA: usa limiteRevision del backend, sin la nota de cálculo', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'REGISTRADA', creadoEn: lima('2026-11-23', '16:00'), limiteRevision: lima('2026-11-24', '15:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Revisión inicial hasta .*\(hora de Lima\)$/);
    expect(frase.textContent).toMatch(/24 nov\.? 2026/);
    expect(frase.textContent).toMatch(/3:00/);
    expect(screen.getByText('Vence en 5 h')).toBeInTheDocument();
    expect(screen.queryByText(NOTA)).not.toBeInTheDocument();
  });

  it('REGISTRADA sin limiteRevision: calcula registro + 4 h hábiles (MEDIA) y lo rotula', () => {
    // lunes 23 nov 16:00 + 4 h → martes 24 nov 11:00
    render(<PlazoSolicitud solicitud={{ estadoApi: 'REGISTRADA', creadoEn: lima('2026-11-23', '16:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Revisión inicial hasta .*\(hora de Lima\)$/);
    expect(frase.textContent).toMatch(/24 nov\.? 2026/);
    expect(frase.textContent).toMatch(/11:00/);
    expect(screen.getByText('Vence en 1 h')).toBeInTheDocument();
    expect(screen.getByText(NOTA)).toBeInTheDocument();
  });

  it('clasificada: usa limiteResolucion del backend sin la nota de cálculo', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA', prioridad: 'Alta', creadoEn: lima('2026-11-20', '09:00'), limiteRevision: lima('2026-11-20', '11:00'), limiteResolucion: lima('2026-11-26', '17:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Resolución hasta .*\(hora de Lima\)$/);
    expect(frase.textContent).toMatch(/26 nov\.? 2026/);
    expect(screen.queryByText(NOTA)).not.toBeInTheDocument();
  });

  it('fechaLimite solo se usa como respaldo si no llega limiteResolucion', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA', fechaLimite: lima('2026-11-25', '17:00') }} ahora={ahora} />);
    expect(screen.getByText(/^Resolución hasta/).textContent).toMatch(/25 nov\.? 2026/);
    expect(screen.queryByText(NOTA)).not.toBeInTheDocument();
  });

  it('clasificada sin limiteResolucion: calcula con RN-012 y lo rotula', () => {
    // ALTA = 16 h hábiles: lunes 23 nov 08:00 → martes 24 nov 17:00
    render(<PlazoSolicitud solicitud={{ estado: 'En evaluación', prioridad: 'Alta', creadoEn: lima('2026-11-23', '08:00') }} ahora={ahora} />);
    const frase = screen.getByText(/^Resolución hasta/);
    expect(frase.textContent).toMatch(/24 nov\.? 2026/);
    expect(frase.textContent).toMatch(/5:00/);
    expect(screen.getByText(NOTA)).toBeInTheDocument();
  });

  it('el código de prioridad del catálogo manda sobre el nombre (y no se confunde con el código del caso)', () => {
    // Nombre "Urgente" sin plazo, pero el catálogo dice ALTA → 16 h hábiles
    render(<PlazoSolicitud solicitud={{ codigo: 'SOL-2026-000001', estadoApi: 'ASIGNADA', prioridad: 'Urgente', prioridadCodigo: 'ALTA', creadoEn: lima('2026-11-23', '08:00') }} ahora={ahora} />);
    expect(screen.getByText(/^Resolución hasta/).textContent).toMatch(/24 nov\.? 2026/);
  });

  it('vencida: muestra el texto "Plazo vencido"', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'EN_ATENCION', prioridad: 'Alta', limiteResolucion: lima('2026-11-23', '17:00') }} ahora={ahora} />);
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

  it('RESUELTA con cero horas hábiles: "menos de 1 h hábil"', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'RESUELTA', prioridad: 'Media', creadoEn: lima('2026-11-23', '18:00'), resueltaEn: lima('2026-11-23', '19:00') }} ahora={ahora} />);
    expect(screen.getByText('Tiempo real de resolución: menos de 1 h hábil')).toBeInTheDocument();
  });

  it('sin fecha de registro ni límites: no renderiza nada o usa el fallback', () => {
    const { container } = render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA' }} ahora={ahora} />);
    expect(container).toBeEmptyDOMElement();
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA' }} variant="inline" fallback="—" ahora={ahora} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('variante inline: fecha en hora de Lima y texto', () => {
    render(<PlazoSolicitud solicitud={{ estadoApi: 'ASIGNADA', limiteResolucion: lima('2026-11-24', '15:00') }} variant="inline" ahora={ahora} />);
    expect(screen.getByText(/^24 nov\.? 2026.*\(hora de Lima\)$/)).toBeInTheDocument();
    expect(screen.getByText('Vence en 5 h')).toBeInTheDocument();
  });
});

describe('solicitudVencida (misma regla en bandeja, tablas, dashboard y detalle)', () => {
  const pasado = lima('2026-11-23', '17:00');
  const futuro = lima('2026-11-25', '17:00');

  it('true si un caso activo superó limiteResolucion', () => {
    expect(solicitudVencida({ estadoApi: 'EN_ATENCION', limiteResolucion: pasado }, ahora)).toBe(true);
    expect(solicitudVencida({ estado: 'Asignada', limiteResolucion: pasado }, ahora)).toBe(true);
  });

  it('false si el límite no ha pasado', () => {
    expect(solicitudVencida({ estadoApi: 'EN_ATENCION', limiteResolucion: futuro }, ahora)).toBe(false);
  });

  it('false si está RESUELTA o CERRADA aunque el límite haya pasado (RN-014)', () => {
    expect(solicitudVencida({ estadoApi: 'RESUELTA', limiteResolucion: pasado }, ahora)).toBe(false);
    expect(solicitudVencida({ estado: 'Cerrada', limiteResolucion: pasado }, ahora)).toBe(false);
  });

  it('usa el cálculo local como respaldo si no llega limiteResolucion', () => {
    // ALTA: 16 h hábiles desde el viernes 20 nov 08:00 → lunes 23 nov 17:00 (ya pasó)
    expect(solicitudVencida({ estadoApi: 'ASIGNADA', prioridad: 'Alta', creadoEn: lima('2026-11-20', '08:00') }, ahora)).toBe(true);
  });

  it('false sin datos suficientes', () => {
    expect(solicitudVencida(null, ahora)).toBe(false);
    expect(solicitudVencida({ estadoApi: 'ASIGNADA' }, ahora)).toBe(false);
  });

  it('coincide con el detalle: "Plazo vencido" cuando solicitudVencida es true', () => {
    const s = { estadoApi: 'EN_ATENCION', limiteResolucion: pasado };
    render(<PlazoSolicitud solicitud={s} ahora={ahora} />);
    expect(solicitudVencida(s, ahora)).toBe(true);
    expect(screen.getByText('Plazo vencido')).toBeInTheDocument();
  });

  it('limiteResolucion del backend tiene prioridad sobre fechaLimite', () => {
    expect(limiteResolucion({ limiteResolucion: futuro, fechaLimite: pasado }).fecha).toEqual(futuro);
  });
});

describe('estimarLimiteClasificacion (RN-012, RN-013): vista previa', () => {
  const creadoEn = lima('2026-11-23', '08:00');

  it('estima el límite desde el registro según la prioridad', () => {
    expect(estimarLimiteClasificacion({ creadoEn }, { codigo: 'ALTA' }).fecha).toEqual(lima('2026-11-24', '17:00'));
    expect(estimarLimiteClasificacion({ creadoEn }, { codigo: 'MEDIA' }).fecha).toEqual(lima('2026-11-27', '17:00'));
  });

  it('una reclasificación solo puede adelantar el límite actual (informativo)', () => {
    const actualMedia = lima('2026-11-27', '17:00');
    const aAlta = estimarLimiteClasificacion({ creadoEn, limiteResolucion: actualMedia }, { codigo: 'ALTA' });
    expect(aAlta.fecha).toEqual(lima('2026-11-24', '17:00'));
    expect(aAlta.conservaActual).toBe(false);
    const aBaja = estimarLimiteClasificacion({ creadoEn, limiteResolucion: actualMedia }, { codigo: 'BAJA' });
    expect(aBaja.fecha).toEqual(actualMedia);
    expect(aBaja.conservaActual).toBe(true);
  });

  it('prioridad sin plazo: sin estimado (muestra el actual si existe)', () => {
    expect(estimarLimiteClasificacion({ creadoEn }, { codigo: 'URGENTE' })).toEqual({ fecha: null, motivo: 'no-definido', conservaActual: false });
    const actual = lima('2026-11-25', '12:00');
    expect(estimarLimiteClasificacion({ creadoEn, limiteResolucion: actual }, { codigo: 'URGENTE' }).fecha).toEqual(actual);
  });
});
