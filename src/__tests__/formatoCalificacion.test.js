import { describe, it, expect } from 'vitest';
import {
  formatPromedio,
  textoPromedioCalificacion,
  describirParticipacion,
} from '../utils/formatoCalificacion.js';

describe('utils/formatoCalificacion.js', () => {
  describe('formatPromedio', () => {
    it('usa coma decimal y un solo decimal', () => {
      expect(formatPromedio(4.25)).toBe('4,3');
      expect(formatPromedio(4)).toBe('4,0');
      expect(formatPromedio(3.04)).toBe('3,0');
    });

    it('devuelve "—" si no es un número válido', () => {
      expect(formatPromedio(null)).toBe('—');
      expect(formatPromedio(undefined)).toBe('—');
      expect(formatPromedio(NaN)).toBe('—');
    });
  });

  describe('textoPromedioCalificacion', () => {
    it('muestra "x,y/5" sin espacios cuando hay calificaciones', () => {
      expect(textoPromedioCalificacion({ promedio: 4.25, total: 4 })).toBe('4,3/5');
    });

    it('muestra "Sin calificaciones" cuando no hay notas', () => {
      expect(textoPromedioCalificacion({ promedio: null, total: 0 })).toBe('Sin calificaciones');
      expect(textoPromedioCalificacion(null)).toBe('Sin calificaciones');
    });
  });

  describe('describirParticipacion', () => {
    it('calificadas / atendidas con porcentaje redondeado', () => {
      expect(describirParticipacion(2, 3)).toBe('2 de 3 (67 %)');
      expect(describirParticipacion(4, 5)).toBe('4 de 5 (80 %)');
      expect(describirParticipacion(0, 3)).toBe('0 de 3 (0 %)');
    });

    it('sin casos atendidos: "Sin datos"', () => {
      expect(describirParticipacion(0, 0)).toBe('Sin datos');
      expect(describirParticipacion(2, undefined)).toBe('Sin datos');
      expect(describirParticipacion(2, null)).toBe('Sin datos');
    });
  });
});
