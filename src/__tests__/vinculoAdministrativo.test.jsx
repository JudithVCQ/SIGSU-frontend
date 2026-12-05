// @vitest-environment jsdom
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { VINCULOS } from '../config/constants';
import { textoVinculo, mapUsuario } from '../services/mappers';
import { vinculoDeUsuarioMock } from '../mocks/usuarios';
import { nombreConVinculo } from '../utils/nombreConVinculo';

// ERS 2.3 y RF-053: el vínculo ADMINISTRATIVO se muestra como "Personal administrativo"
const PERSONAL = 'Personal administrativo';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('Vínculo ADMINISTRATIVO: "Personal administrativo"', () => {
  it('el catálogo de vínculos y el mapper usan el texto del ERS; Estudiante y Docente no cambian', () => {
    expect(VINCULOS).toEqual({ ESTUDIANTE: 'Estudiante', DOCENTE: 'Docente', ADMINISTRATIVO: PERSONAL });
    expect(textoVinculo('ADMINISTRATIVO')).toBe(PERSONAL);
    expect(textoVinculo('ESTUDIANTE')).toBe('Estudiante');
    expect(textoVinculo('DOCENTE')).toBe('Docente');
    expect(nombreConVinculo('Pedro Sánchez', textoVinculo('ADMINISTRATIVO'))).toBe('Pedro Sánchez (Personal administrativo)');
  });

  it('los mocks usan el mismo texto que el mapper', () => {
    expect(vinculoDeUsuarioMock(103)).toBe(PERSONAL);
    expect(vinculoDeUsuarioMock(101)).toBe('Estudiante');
  });

  it('ningún archivo de la app muestra el texto antiguo "Administrativo" como vínculo', () => {
    const SRC = path.resolve(__dirname, '..');
    const archivos = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' ? [] : archivos(p);
      return /\.(jsx?|json)$/.test(e.name) ? [p] : [];
    });
    const malos = archivos(SRC).filter((f) => /['"`>]Administrativo['"`<]/.test(fs.readFileSync(f, 'utf8')));
    expect(malos.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it('gestión de usuarios muestra al solicitante con "Personal administrativo"', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const usuarios = await import('../services/usuarios.js');
    const catalogos = await import('../services/catalogos.js');
    const auth = await import('../hooks/useAuth');
    const { mapUsuario: map } = await import('../services/mappers.js');
    vi.spyOn(usuarios, 'getUsuarios').mockResolvedValue([
      map({ id: 3, nombres: 'Pedro', apellidos: 'Sánchez', correo: 'pedro@u.edu', rol: 'SOLICITANTE', vinculo: 'ADMINISTRATIVO', activo: true }),
    ]);
    vi.spyOn(usuarios, 'getRoles').mockResolvedValue(['SOLICITANTE', 'TECNICO', 'SUPERVISOR', 'ADMINISTRADOR']);
    vi.spyOn(catalogos, 'getAreas').mockResolvedValue([]);
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 1, nombre: 'Admin Prueba', rol: 'ADMINISTRADOR' } });
    const { default: GestionUsuarios } = await import('../administracion/GestionUsuarios.jsx');
    const { ToastProvider } = await import('../components/Toast');
    render(<ToastProvider><GestionUsuarios /></ToastProvider>);
    expect((await screen.findAllByText(/Pedro Sánchez \(Personal administrativo\)/)).length).toBeGreaterThan(0);
  });

  it('clasificación y panel de otras solicitudes muestran "Personal administrativo"', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const solicitudes = await import('../services/solicitudes.js');
    const catalogos = await import('../services/catalogos.js');
    const auth = await import('../hooks/useAuth');
    const { textoVinculo: texto } = await import('../services/mappers.js');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
    vi.spyOn(solicitudes, 'getSolicitudesPorSolicitante').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getCategorias').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getPrioridades').mockResolvedValue([]);
    vi.spyOn(catalogos, 'getAreas').mockResolvedValue([]);
    vi.spyOn(solicitudes, 'getSolicitudAny').mockResolvedValue({
      id: 7, codigo: 'SOL-2026-000007', titulo: 'Proyector sin señal', descripcion: 'No detecta HDMI', ubicacion: 'Aula 205',
      estadoApi: 'REGISTRADA', estado: 'Registrada', responsable: 'Sin asignar',
      solicitanteId: 3, solicitante: 'Pedro Sánchez', vinculoSolicitante: texto('ADMINISTRATIVO'),
      creadoEn: '2026-11-23T13:00:00Z',
    });
    const { default: ClasificarSolicitud } = await import('../solicitudes/ClasificarSolicitud.jsx');
    const { ToastProvider } = await import('../components/Toast');
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/supervisor/solicitudes/7/clasificar']}>
          <Routes><Route path="/supervisor/solicitudes/:id/clasificar" element={<ClasificarSolicitud />} /></Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(await screen.findByText(/Solicitante: Pedro Sánchez \(Personal administrativo\)/)).toBeInTheDocument();
    // Resumen + panel de otras solicitudes del mismo solicitante
    expect(screen.getAllByText(/Pedro Sánchez \(Personal administrativo\)/).length).toBeGreaterThanOrEqual(2);
  });

  it('el mapper de usuarios traduce el vínculo', () => {
    expect(mapUsuario({ id: 1, vinculo: 'ADMINISTRATIVO' }).vinculo).toBe(PERSONAL);
  });
});
