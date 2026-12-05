import { describe, it, expect } from 'vitest';
import { INITIAL_SOLICITUDES } from '../mocks/solicitudes.js';

// Los mocks imitan la salida de los mappers con los nombres de campo del contrato.
describe('mocks/solicitudes.js: formato del contrato', () => {
  const s131 = INITIAL_SOLICITUDES.find((s) => s.codigo === 'SIG-00131');

  it('los comentarios traen autorNombre (SeguimientoResponse) y conservan el alias nombre', () => {
    expect(s131.comentarios.length).toBeGreaterThan(0);
    for (const c of s131.comentarios) {
      expect(c.autorNombre).toBe(c.nombre);
      expect(c.autorNombre).not.toBe('');
    }
  });

  it('las evidencias traen autorNombre (EvidenciaResponse) y el alias cargadoPor', () => {
    for (const e of s131.evidencias) {
      expect(e.autorNombre).toBe(s131.solicitante);
      expect(e.cargadoPor).toBe(e.autorNombre);
    }
  });

  it('todas las solicitudes tienen los campos nuevos de SolicitudResponse', () => {
    for (const s of INITIAL_SOLICITUDES) {
      expect(s).toHaveProperty('limiteRevision');
      expect(s).toHaveProperty('limiteResolucion');
      expect(s).toHaveProperty('tipoCierre');
      expect(s).toHaveProperty('reaperturaPendiente');
      expect(s).not.toHaveProperty('fechaLimite');
    }
  });
});
