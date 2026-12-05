// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { normalizarTexto, buscarDuplicadoActivo } from '../utils/duplicados';

describe('normalizarTexto (RN-021)', () => {
  it('minúsculas, sin tildes, sin signos y con espacios normalizados', () => {
    expect(normalizarTexto('  Proyector   SIN señal, ¡en el AULA 205!  ')).toBe('proyector sin senal en el aula 205');
    expect(normalizarTexto('Pabellón A - Aula 205')).toBe(normalizarTexto('pabellon a aula 205'));
    expect(normalizarTexto(null)).toBe('');
  });
});

describe('buscarDuplicadoActivo', () => {
  const lista = [
    { codigo: 'SOL-1', titulo: 'Proyector sin señal', ubicacion: 'Aula 205', estadoApi: 'ASIGNADA' },
    { codigo: 'SOL-2', titulo: 'Fuga de agua', ubicacion: 'Baño 2', estadoApi: 'CERRADA' },
    { codigo: 'SOL-3', titulo: 'Luz', ubicacion: 'Pasillo', estado: 'En atención' },
  ];

  it('coincide solo si título y ubicación coinciden en un caso activo', () => {
    expect(buscarDuplicadoActivo(lista, { titulo: 'PROYECTOR sin senal.', ubicacion: 'aula  205' })?.codigo).toBe('SOL-1');
    expect(buscarDuplicadoActivo(lista, { titulo: 'luz', ubicacion: 'pasillo' })?.codigo).toBe('SOL-3');
  });

  it('no coincide con otra ubicación, otro título o un caso cerrado', () => {
    expect(buscarDuplicadoActivo(lista, { titulo: 'Proyector sin señal', ubicacion: 'Aula 206' })).toBeNull();
    expect(buscarDuplicadoActivo(lista, { titulo: 'Proyector', ubicacion: 'Aula 205' })).toBeNull();
    expect(buscarDuplicadoActivo(lista, { titulo: 'Fuga de agua', ubicacion: 'Baño 2' })).toBeNull();
  });
});

describe('NuevaSolicitud: aviso de duplicado', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  async function preparar({ propias, crearImpl }) {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const solicitudes = await import('../services/solicitudes.js');
    const auth = await import('../hooks/useAuth');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 5, nombre: 'Camila Rojas', rol: 'SOLICITANTE' } });
    const getSpy = vi.spyOn(solicitudes, 'getSolicitudes');
    if (propias instanceof Error) getSpy.mockRejectedValue(propias);
    else getSpy.mockResolvedValue(propias);
    const crearSpy = vi.spyOn(solicitudes, 'crearSolicitud').mockImplementation(crearImpl);
    const { default: NuevaSolicitud } = await import('../solicitudes/NuevaSolicitud');
    // Tras resetModules, el provider debe salir del mismo módulo que usa la vista
    const { ToastProvider } = await import('../components/Toast');
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/nueva']}>
          <Routes>
            <Route path="/nueva" element={<NuevaSolicitud />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText(/^Título/), { target: { value: 'Proyector sin señal' } });
    fireEvent.change(screen.getByLabelText(/^Ubicación/), { target: { value: 'Aula 205' } });
    fireEvent.change(screen.getByLabelText(/^Descripción/), { target: { value: 'No detecta ninguna fuente HDMI' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar solicitud' }));
    return { crearSpy };
  }

  const activa = { id: 9, codigo: 'SOL-2026-000009', titulo: 'PROYECTOR sin senal', ubicacion: 'aula 205', estadoApi: 'EN_ATENCION', solicitanteId: 5 };

  it('si coincide, no crea la solicitud y muestra el aviso con enlace', async () => {
    const { crearSpy } = await preparar({ propias: [activa], crearImpl: vi.fn() });
    expect(await screen.findByText(/Ya tienes una solicitud activa con el mismo título y ubicación/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'SOL-2026-000009' })).toHaveAttribute('href', '/solicitudes/SOL-2026-000009');
    expect(crearSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Volver al formulario' }));
    expect(screen.getByLabelText(/^Título/)).toHaveValue('Proyector sin señal');
  });

  it('ignora solicitudes de otro solicitante o ya cerradas', async () => {
    const { crearSpy } = await preparar({
      propias: [{ ...activa, solicitanteId: 8 }, { ...activa, estadoApi: 'CERRADA' }],
      crearImpl: async () => ({ id: 10, codigo: 'SOL-2026-000010' }),
    });
    expect(await screen.findByText(/Solicitud registrada correctamente/)).toBeInTheDocument();
    expect(crearSpy).toHaveBeenCalledTimes(1);
  });

  it('si el backend responde 409 SOLICITUD_DUPLICADA, muestra el aviso y enlaza por código', async () => {
    await preparar({
      propias: [],
      crearImpl: async () => {
        throw Object.assign(new Error('Duplicada'), {
          status: 409,
          body: { codigo: 'SOLICITUD_DUPLICADA', solicitudExistenteId: 3, solicitudExistenteCodigo: 'SOL-2026-000003' },
        });
      },
    });
    expect(await screen.findByText(/Ya tienes una solicitud activa con el mismo título y ubicación/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'SOL-2026-000003' })).toHaveAttribute('href', '/solicitudes/SOL-2026-000003');
  });

  it('un 409 SOLICITUD_DUPLICADA sin código no ofrece un enlace roto', async () => {
    await preparar({
      propias: [],
      crearImpl: async () => {
        throw Object.assign(new Error('Duplicada'), {
          status: 409,
          body: { codigo: 'SOLICITUD_DUPLICADA', solicitudExistenteId: 3 },
        });
      },
    });
    expect(await screen.findByText(/Ya tienes una solicitud activa con el mismo título y ubicación/)).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ir a Mis solicitudes' })).toBeInTheDocument();
  });

  it('otro 409 (sin codigo SOLICITUD_DUPLICADA) se muestra como error normal', async () => {
    await preparar({
      propias: [],
      crearImpl: async () => {
        throw Object.assign(new Error('Conflicto en los datos'), { status: 409, body: { message: 'Conflicto en los datos' } });
      },
    });
    expect(await screen.findByText('Conflicto en los datos')).toBeInTheDocument();
    expect(screen.queryByText(/Ya tienes una solicitud activa/)).not.toBeInTheDocument();
  });

  it('si falla la consulta previa, permite el envío', async () => {
    const { crearSpy } = await preparar({
      propias: new Error('Sin conexión'),
      crearImpl: async () => ({ id: 11, codigo: 'SOL-2026-000011' }),
    });
    expect(await screen.findByText(/Solicitud registrada correctamente/)).toBeInTheDocument();
    expect(crearSpy).toHaveBeenCalledTimes(1);
  });
});
