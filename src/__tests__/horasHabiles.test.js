import { describe, it, expect } from 'vitest';
import { sumarHorasHabiles, horasHabilesEntre, estaVencido } from '../utils/horasHabiles';
import { FERIADOS_PE, HORAS_DIA_HABIL } from '../config/calendario';
import {
  LIMITE_RESOLUCION,
  codigoPrioridad,
  horasPlazoEstado,
  horasLimiteResolucion,
} from '../config/plazos';

// Instantes en hora de Lima (UTC-5): las pruebas no dependen de la zona del equipo.
const lima = (fecha, hora) => new Date(`${fecha}T${hora}:00-05:00`);

describe('sumarHorasHabiles (RN-010)', () => {
  it('viernes 16:00 + 2 h → lunes 09:00', () => {
    expect(sumarHorasHabiles(lima('2026-11-27', '16:00'), 2, [])).toEqual(lima('2026-11-30', '09:00'));
  });

  it('11:30 + 1 h → 13:30 (salta el almuerzo)', () => {
    expect(sumarHorasHabiles(lima('2026-11-24', '11:30'), 1, [])).toEqual(lima('2026-11-24', '13:30'));
  });

  it('salta los feriados', () => {
    // Lunes 7 dic 16:00 + 2 h: 8 y 9 dic son feriados → jueves 10 dic 09:00
    expect(sumarHorasHabiles(lima('2026-12-07', '16:00'), 2, FERIADOS_PE)).toEqual(lima('2026-12-10', '09:00'));
  });

  it('inicio fuera de horario: empieza en la siguiente apertura', () => {
    expect(sumarHorasHabiles(lima('2026-11-24', '06:30'), 1, [])).toEqual(lima('2026-11-24', '09:00'));
    expect(sumarHorasHabiles(lima('2026-11-24', '12:20'), 1, [])).toEqual(lima('2026-11-24', '14:00'));
    expect(sumarHorasHabiles(lima('2026-11-24', '19:00'), 1, [])).toEqual(lima('2026-11-25', '09:00'));
  });

  it('inicio en sábado: empieza el lunes', () => {
    expect(sumarHorasHabiles(lima('2026-11-28', '10:00'), 4, [])).toEqual(lima('2026-11-30', '12:00'));
  });

  it('un día hábil son 8 h', () => {
    expect(HORAS_DIA_HABIL).toBe(8);
    expect(sumarHorasHabiles(lima('2026-11-24', '08:00'), 8, [])).toEqual(lima('2026-11-24', '17:00'));
  });

  it('usa FERIADOS_PE por defecto y devuelve null con datos inválidos', () => {
    expect(sumarHorasHabiles(lima('2026-12-24', '16:00'), 2)).toEqual(lima('2026-12-28', '09:00'));
    expect(sumarHorasHabiles(new Date('x'), 2)).toBeNull();
    expect(sumarHorasHabiles(lima('2026-11-24', '08:00'), -1)).toBeNull();
  });
});

describe('horasHabilesEntre y estaVencido', () => {
  it('cuenta solo horas hábiles', () => {
    expect(horasHabilesEntre(lima('2026-11-27', '16:00'), lima('2026-11-30', '09:00'), [])).toBe(2);
    expect(horasHabilesEntre(lima('2026-11-24', '11:30'), lima('2026-11-24', '13:30'), [])).toBe(1);
  });

  it('estaVencido compara con "ahora" recibido como parámetro', () => {
    const limite = lima('2026-11-24', '10:00');
    expect(estaVencido(limite, lima('2026-11-24', '10:01'))).toBe(true);
    expect(estaVencido(limite, lima('2026-11-24', '10:00'))).toBe(false);
    expect(estaVencido(null, lima('2026-11-24', '10:00'))).toBe(false);
  });
});

describe('plazos (RN-011, RN-012)', () => {
  it('límite de resolución: ALTA 16, MEDIA 40, BAJA 72', () => {
    expect(LIMITE_RESOLUCION).toEqual({ ALTA: 16, MEDIA: 40, BAJA: 72 });
  });

  it('sin prioridad se aplica MEDIA', () => {
    expect(horasPlazoEstado('', 'REGISTRADA')).toBe(4);
    expect(horasLimiteResolucion('')).toBe(40);
  });

  it('prioridad sin plazo definido devuelve null', () => {
    expect(horasLimiteResolucion('URGENTE')).toBeNull();
    expect(horasPlazoEstado('URGENTE', 'ASIGNADA')).toBeNull();
  });

  it('reconoce la prioridad por código o por nombre', () => {
    expect(codigoPrioridad({ codigo: 'ALTA', nombre: 'Muy alta' })).toBe('ALTA');
    expect(codigoPrioridad({ prioridad: 'Baja' })).toBe('BAJA');
    expect(codigoPrioridad('media')).toBe('MEDIA');
    expect(codigoPrioridad(null)).toBe('');
  });
});
