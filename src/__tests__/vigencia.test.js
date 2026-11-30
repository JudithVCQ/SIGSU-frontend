import { describe, it, expect } from 'vitest';
import {
  obtenerFechaRegistro,
  esFinalizada,
  textoRestante,
  aFechaInput,
  fechaInputAIso,
  formatearFechaHoraLima,
} from '../config/vigencia.js';

// Fechas construidas en hora local para que las pruebas no dependan de la zona horaria.
const local = (d, h = 0, m = 0, s = 0) => new Date(2026, 10, d, h, m, s); // noviembre 2026

describe('config/vigencia.js', () => {
  const ahora = local(13, 10); // 13 nov 2026, 10:00

  describe('textoRestante', () => {
    it('con menos de 24 h muestra las horas completas restantes', () => {
      expect(textoRestante(local(13, 23, 59, 59), ahora)).toBe('Vence en 13 h');
      expect(textoRestante(local(14, 9, 59), ahora)).toBe('Vence en 23 h');
    });

    it('con menos de 1 h muestra "Vence en menos de 1 h"', () => {
      expect(textoRestante(local(13, 10, 30), ahora)).toBe('Vence en menos de 1 h');
    });

    it('con 24 h o más cuenta días de calendario', () => {
      expect(textoRestante(local(14, 10), ahora)).toBe('Vence en 1 día');
      expect(textoRestante(local(16, 23, 59, 59), ahora)).toBe('Vence en 3 días');
    });
  });

  describe('esFinalizada', () => {
    it('true para RESUELTA o CERRADA (enum o etiqueta)', () => {
      expect(esFinalizada({ estadoApi: 'RESUELTA' })).toBe(true);
      expect(esFinalizada({ estado: 'Cerrada' })).toBe(true);
    });

    it('false para estados activos o sin solicitud', () => {
      expect(esFinalizada({ estadoApi: 'EN_ATENCION' })).toBe(false);
      expect(esFinalizada(null)).toBe(false);
    });
  });

  describe('formatearFechaHoraLima', () => {
    it('formatea fecha y hora en America/Lima sin importar la zona del equipo', () => {
      const texto = formatearFechaHoraLima(new Date('2026-11-14T03:00:00Z')); // 13 nov, 22:00 Lima
      expect(texto).toMatch(/^13 nov\.? 2026/);
      expect(texto).toMatch(/10:00/);
    });

    it('retorna cadena vacía ante valores inválidos', () => {
      expect(formatearFechaHoraLima(null)).toBe('');
      expect(formatearFechaHoraLima(new Date('x'))).toBe('');
    });
  });

  describe('aFechaInput / fechaInputAIso', () => {
    it('aFechaInput usa la fecha local, también a las 23:59', () => {
      expect(aFechaInput(local(13, 23, 59, 59))).toBe('2026-11-13');
      expect(aFechaInput(local(1, 0, 0, 0))).toBe('2026-11-01');
    });

    it('aFechaInput retorna cadena vacía ante valores inválidos', () => {
      expect(aFechaInput(null)).toBe('');
      expect(aFechaInput(new Date('x'))).toBe('');
    });

    it('fechaInputAIso devuelve el fin del día local y es reversible con aFechaInput', () => {
      const iso = fechaInputAIso('2026-11-15');
      expect(new Date(iso).getTime()).toBe(local(15, 23, 59, 59).getTime());
      expect(aFechaInput(new Date(iso))).toBe('2026-11-15');
    });

    it('fechaInputAIso retorna null si no hay valor o es inválido', () => {
      expect(fechaInputAIso('')).toBeNull();
      expect(fechaInputAIso('no-es-fecha')).toBeNull();
    });
  });

  describe('obtenerFechaRegistro', () => {
    const fechaRegistroFija = new Date('2026-10-10T10:00:00.000Z');

    it('obtiene la fecha cuando se proporciona como Date en fechaRegistro', () => {
      expect(obtenerFechaRegistro({ fechaRegistro: fechaRegistroFija })).toEqual(fechaRegistroFija);
    });

    it('parsea string ISO en fechaRegistro', () => {
      const res = obtenerFechaRegistro({ fechaRegistro: '2026-10-10T10:00:00.000Z' });
      expect(res.getTime()).toBe(fechaRegistroFija.getTime());
    });

    it('utiliza creadoEn si fechaRegistro no está presente', () => {
      const res = obtenerFechaRegistro({ creadoEn: '2026-10-10T10:00:00.000Z' });
      expect(res.getTime()).toBe(fechaRegistroFija.getTime());
    });

    it('retorna null ante solicitudes sin fecha válida', () => {
      expect(obtenerFechaRegistro(null)).toBeNull();
      expect(obtenerFechaRegistro({})).toBeNull();
      expect(obtenerFechaRegistro({ fechaRegistro: 'fecha-invalida' })).toBeNull();
    });
  });
});
