// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const tecnico = { id: 9, nombre: 'Diego Morales', rol: 'TECNICO' };
const solicitud = (estadoApi, estado, extra = {}) => ({
  id: 7,
  codigo: 'SOL-2026-000007',
  titulo: 'Proyector sin señal',
  descripcion: 'No detecta HDMI',
  ubicacion: 'Aula 205',
  categoria: 'Mantenimiento',
  prioridad: 'Alta',
  responsableId: 9,
  responsable: 'Diego Morales',
  estadoApi,
  estado,
  ...extra,
});

async function abrirAtencion(datos) {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.resetModules();
  const solicitudes = await import('../services/solicitudes.js');
  const auth = await import('../hooks/useAuth');
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: tecnico });
  vi.spyOn(solicitudes, 'getSeguimientos').mockResolvedValue([]);
  vi.spyOn(solicitudes, 'getEvidencias').mockResolvedValue([]);
  vi.spyOn(solicitudes, 'getSolicitudByCodigo').mockResolvedValue(datos);
  const { default: AtencionSolicitud } = await import('../solicitudes/AtencionSolicitud.jsx');
  render(
    <MemoryRouter initialEntries={['/tecnico/atencion/SOL-2026-000007']}>
      <Routes>
        <Route path="/tecnico/atencion/:id" element={<AtencionSolicitud />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: /Proyector sin señal/ });
}

/** true si `a` aparece antes que `b` en el documento. */
const antes = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('AtencionSolicitud: orden según el flujo de trabajo', () => {
  it('Actividad va antes que Evidencias, y la solución con "Marcar como Resuelta" al final', async () => {
    await abrirAtencion(solicitud('EN_ATENCION', 'En atención'));
    const datos = screen.getByRole('heading', { name: 'Datos del servicio reportado' });
    const actividad = screen.getByRole('heading', { name: 'Actividad' });
    const evidencias = screen.getByRole('heading', { name: /Evidencias técnicas/ });
    const solucion = screen.getByRole('heading', { name: 'Registrar solución técnica' });
    const resolver = screen.getByRole('button', { name: 'Marcar como Resuelta' });

    expect(antes(datos, actividad)).toBe(true);
    expect(antes(actividad, evidencias)).toBe(true);
    expect(antes(evidencias, solucion)).toBe(true);
    expect(antes(evidencias, resolver)).toBe(true);
    expect(antes(screen.getByLabelText('Registrar nota de avance'), resolver)).toBe(true);
  });

  it('la solución ya registrada también se muestra después de Actividad y Evidencias', async () => {
    await abrirAtencion(solicitud('RESUELTA', 'Resuelta', { solucion: 'Se cambió el cable HDMI.' }));
    const actividad = screen.getByRole('heading', { name: 'Actividad' });
    const evidencias = screen.getByRole('heading', { name: /Evidencias técnicas/ });
    const aplicada = screen.getByRole('heading', { name: 'Solución técnica aplicada' });
    expect(antes(actividad, aplicada)).toBe(true);
    expect(antes(evidencias, aplicada)).toBe(true);
  });
});
