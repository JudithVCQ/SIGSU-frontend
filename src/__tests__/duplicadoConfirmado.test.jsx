// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import * as authHook from '../hooks/useAuth';
import * as solicitudes from '../services/solicitudes.js';
import { getSolicitudesMock } from '../mocks/solicitudes.js';
import ClasificarSolicitud from '../solicitudes/ClasificarSolicitud';
import DetalleSolicitud from '../solicitudes/DetalleSolicitud';
import { ToastProvider } from '../components/Toast';

const solicitud = (codigo) => getSolicitudesMock().find((s) => s.codigo === codigo);
const original = { ...solicitud('SIG-00133') };

function renderRuta(ruta) {
  vi.spyOn(authHook, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Martínez', rol: 'SUPERVISOR' } });
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
          <Route path="/supervisor/solicitudes/:id/clasificar" element={<ClasificarSolicitud />} />
          <Route path="/supervisor/solicitudes" element={<p>bandeja</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

function restaurar() {
  const actual = solicitud('SIG-00133');
  Object.keys(actual).forEach((k) => { if (!(k in original)) delete actual[k]; });
  Object.assign(actual, original);
}

beforeEach(restaurar);
afterEach(() => {
  restaurar();
  vi.restoreAllMocks();
});

describe('Confirmar un duplicado al clasificar', () => {
  const abrirModal = async () => {
    renderRuta('/supervisor/solicitudes/SIG-00133/clasificar');
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar esta como duplicada de SIG-00131' }));
    return screen.getByRole('dialog', { name: 'Marcar como duplicada' });
  };

  it('solo ofrece la acción en las solicitudes activas', async () => {
    renderRuta('/supervisor/solicitudes/SIG-00133/clasificar');
    expect(await screen.findByRole('button', { name: 'Marcar esta como duplicada de SIG-00131' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Marcar esta como duplicada de SIG-00109' })).not.toBeInTheDocument();
  });

  it('muestra las dos solicitudes y exige el motivo', async () => {
    const spy = vi.spyOn(solicitudes, 'confirmarDuplicado');
    const dialogo = await abrirModal();
    expect(within(dialogo).getByText('SIG-00133')).toBeInTheDocument();
    expect(within(dialogo).getByText('SIG-00131')).toBeInTheDocument();
    expect(within(dialogo).getByText(solicitud('SIG-00131').titulo)).toBeInTheDocument();

    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar duplicado' }));
    expect(within(dialogo).getByText('Escribe el motivo.')).toBeInTheDocument();
    expect(within(dialogo).getByLabelText('Motivo *')).toHaveAttribute('maxlength', '250');
    expect(spy).not.toHaveBeenCalled();
  });

  it('al confirmar avisa, cierra la solicitud y vuelve a la bandeja', async () => {
    const spy = vi.spyOn(solicitudes, 'confirmarDuplicado');
    const dialogo = await abrirModal();
    fireEvent.change(within(dialogo).getByLabelText('Motivo *'), { target: { value: 'Mismo equipo' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar duplicado' }));

    expect(await screen.findByText('bandeja')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('SIG-00133 se cerró como duplicada de SIG-00131.');
    expect(spy).toHaveBeenCalledWith(133, { solicitudPrincipalId: 131, motivo: 'Mismo equipo' });
    expect(solicitud('SIG-00133')).toMatchObject({
      estadoApi: 'CERRADA', tipoCierre: 'DUPLICADA', solicitudPrincipalCodigo: 'SIG-00131',
    });
  });
});

describe('Detalle de una duplicada', () => {
  it('avisa de la principal con un enlace', () => {
    Object.assign(solicitud('SIG-00133'), {
      estado: 'Cerrada', estadoApi: 'CERRADA', tipoCierre: 'DUPLICADA', solicitudPrincipalCodigo: 'SIG-00131',
    });
    const { container } = renderRuta('/solicitudes/SIG-00133');
    expect(container.querySelector('.aviso-duplicada')).toHaveTextContent('Cerrada por ser duplicada de SIG-00131');
    expect(screen.getByRole('link', { name: 'SIG-00131' })).toHaveAttribute('href', '/solicitudes/SIG-00131');
  });
});

describe('services/solicitudes (modo API)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('confirma el duplicado y envía tipoCierre al cambiar de estado', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => new Response(
      JSON.stringify(String(url).includes('/prioridades') ? [] : { id: 9, estado: 'CERRADA' }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const api = await import('../services/solicitudes.js');
    const peticion = (final) => fetchSpy.mock.calls.find(([url]) => String(url).endsWith(final));

    await api.confirmarDuplicado(9, { solicitudPrincipalId: 4, motivo: ' Repetida ' });
    const [, duplicado] = peticion('/api/solicitudes/9/duplicado');
    expect(duplicado.method).toBe('PUT');
    expect(JSON.parse(duplicado.body)).toEqual({ solicitudPrincipalId: 4, motivo: 'Repetida' });

    await api.cambiarEstado(9, 'CERRADA', { tipoCierre: 'DUPLICADA', solicitudPrincipalId: 4 });
    const [, estado] = peticion('/api/solicitudes/9/estado');
    expect(JSON.parse(estado.body)).toEqual({ estado: 'CERRADA', tipoCierre: 'DUPLICADA', solicitudPrincipalId: 4 });

    await expect(api.confirmarDuplicado(9, { solicitudPrincipalId: 4, motivo: '  ' })).rejects.toThrow('motivo');
  });
});
