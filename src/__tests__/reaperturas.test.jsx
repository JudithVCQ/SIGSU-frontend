// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import * as authHook from '../hooks/useAuth';
import { getSolicitudesMock } from '../mocks/solicitudes.js';
import { resetReaperturasMock } from '../mocks/reaperturas.js';
import { resetCalificacionesMock } from '../mocks/calificaciones.js';
import * as reaperturas from '../services/reaperturas.js';
import DetalleSolicitud from '../solicitudes/DetalleSolicitud';
import RevisarCerrar from '../solicitudes/RevisarCerrar';
import MisSolicitudes from '../solicitudes/MisSolicitudes';
import { ToastProvider } from '../components/Toast';

const solicitud = (codigo) => getSolicitudesMock().find((s) => s.codigo === codigo);

function renderRuta(ruta, rol) {
  vi.spyOn(authHook, 'useAuth').mockReturnValue({ user: { id: 101, nombre: 'Camila Rojas', rol } });
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
          <Route path="/supervisor/solicitudes/:id/cerrar" element={<RevisarCerrar />} />
          <Route path="/solicitante/solicitudes" element={<MisSolicitudes />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeEach(() => {
  resetReaperturasMock();
  resetCalificacionesMock();
});
afterEach(() => vi.restoreAllMocks());

describe('Solicitante: pedir la reapertura', () => {
  it('confirma en un modal y deja el aviso de revisión', async () => {
    const spy = vi.spyOn(reaperturas, 'solicitar');
    renderRuta('/solicitudes/SIG-00118', 'SOLICITANTE');

    fireEvent.click(screen.getByRole('button', { name: 'Solicitar reapertura' }));
    const dialogo = screen.getByRole('dialog');
    expect(dialogo).toHaveTextContent('volverá al supervisor');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Solicitar reapertura' }));

    expect(await screen.findByText('Reapertura solicitada. El supervisor la está revisando.')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith(118);
    expect(screen.queryByRole('button', { name: 'Solicitar reapertura' })).not.toBeInTheDocument();
    expect(solicitud('SIG-00118').reaperturaPendiente).toBe(true);
  });

  it('con una reapertura pendiente muestra el aviso y no el botón', () => {
    renderRuta('/solicitudes/SIG-00115', 'SOLICITANTE');
    expect(screen.getByText('Reapertura solicitada. El supervisor la está revisando.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Solicitar reapertura' })).not.toBeInTheDocument();
  });

  it('la tarjeta Estado de una Resuelta con reapertura pendiente no la da por completada', () => {
    renderRuta('/solicitudes/SIG-00115', 'SOLICITANTE');
    expect(document.querySelector('.estado-texto')).toHaveTextContent('Pediste reabrir el caso. El supervisor lo está revisando.');
    expect(screen.queryByText('El servicio fue completado. Gracias por reportarlo.')).not.toBeInTheDocument();
  });

  it('sin reapertura pendiente, la Resuelta conserva el texto de servicio completado', () => {
    renderRuta('/solicitudes/SIG-00118', 'SOLICITANTE');
    expect(document.querySelector('.estado-texto')).toHaveTextContent('El servicio fue completado. Gracias por reportarlo.');
  });

  it('no ofrece reabrir una cerrada ni al supervisor', () => {
    const { unmount } = renderRuta('/solicitudes/SIG-00109', 'SOLICITANTE');
    expect(screen.queryByRole('button', { name: 'Solicitar reapertura' })).not.toBeInTheDocument();
    unmount();
    renderRuta('/solicitudes/SIG-00118', 'SUPERVISOR');
    expect(screen.queryByRole('button', { name: 'Solicitar reapertura' })).not.toBeInTheDocument();
  });

  it('si el backend lo rechaza, avisa con su mensaje', async () => {
    vi.spyOn(reaperturas, 'solicitar').mockRejectedValue(
      Object.assign(new Error('x'), { status: 400, body: { message: 'La solicitud ya está cerrada' } }),
    );
    renderRuta('/solicitudes/SIG-00118', 'SOLICITANTE');
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar reapertura' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Solicitar reapertura' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La solicitud ya está cerrada');
  });
});

describe('Supervisor: cierre bloqueado y decisión', () => {
  const botonCerrar = () => screen.getByRole('button', { name: 'Cerrar solicitud formalmente' });

  it('deshabilita el cierre y explica el motivo', () => {
    renderRuta('/supervisor/solicitudes/SIG-00115/cerrar', 'SUPERVISOR');
    expect(botonCerrar()).toBeDisabled();
    expect(screen.getByText('Hay una reapertura pendiente de decisión')).toBeInTheDocument();
  });

  it('rechazar exige motivo y luego permite cerrar', async () => {
    const spy = vi.spyOn(reaperturas, 'decidir');
    renderRuta('/supervisor/solicitudes/SIG-00115/cerrar', 'SUPERVISOR');

    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(screen.getByText('Escribe el motivo de la decisión.')).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();

    const motivo = screen.getByLabelText('Motivo de la decisión *');
    expect(motivo).toHaveAttribute('maxlength', '250');
    fireEvent.change(motivo, { target: { value: 'El equipo se verificó en sitio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));

    await waitFor(() => expect(botonCerrar()).toBeEnabled());
    expect(spy).toHaveBeenCalledWith(115, 1, { decision: 'RECHAZAR', motivo: 'El equipo se verificó en sitio' });
    expect(screen.queryByText('Hay una reapertura pendiente de decisión')).not.toBeInTheDocument();
  });

  it('aprobar devuelve el caso a atención', async () => {
    renderRuta('/supervisor/solicitudes/SIG-00115/cerrar', 'SUPERVISOR');
    fireEvent.change(screen.getByLabelText('Motivo de la decisión *'), { target: { value: 'Sigue fallando' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Reapertura aprobada');
    expect(solicitud('SIG-00115')).toMatchObject({ estadoApi: 'EN_ATENCION', reaperturaPendiente: false });
  });
});

describe('Invitación a calificar en Mis solicitudes', () => {
  it('enlaza al detalle de las resueltas sin nota', () => {
    renderRuta('/solicitante/solicitudes', 'SOLICITANTE');
    const enlaces = screen.getAllByRole('link', { name: /Califica la atención\s*de SIG-00118/ });
    expect(enlaces[0]).toHaveAttribute('href', '/solicitudes/SIG-00118');
    // Con nota, o con el plazo vencido, no se invita
    expect(screen.queryByRole('link', { name: /de SIG-00109/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /de SIG-00115/ })).not.toBeInTheDocument();
  });
});

describe('Supervisor: decisión con el reaperturaId de la solicitud', () => {
  it('rechazar deja el caso Resuelta y por cerrar; no queda el texto técnico', async () => {
    renderRuta('/supervisor/solicitudes/SIG-00115/cerrar', 'SUPERVISOR');
    expect(screen.queryByText(/se habilitará cuando el backend/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Motivo de la decisión *'), { target: { value: 'Funciona bien' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Reapertura rechazada. El caso sigue Resuelta.');
    expect(solicitud('SIG-00115')).toMatchObject({ estadoApi: 'RESUELTA', reaperturaPendiente: false, reaperturaId: null });
    expect(screen.queryByRole('heading', { name: 'Reapertura solicitada' })).not.toBeInTheDocument();
  });

  it('si el backend rechaza la decisión, el error queda en el panel y se puede reintentar', async () => {
    const spy = vi.spyOn(reaperturas, 'decidir').mockRejectedValue(
      Object.assign(new Error('x'), { status: 409, body: { message: 'La reapertura ya fue decidida' } }),
    );
    renderRuta('/supervisor/solicitudes/SIG-00115/cerrar', 'SUPERVISOR');
    fireEvent.change(screen.getByLabelText('Motivo de la decisión *'), { target: { value: 'Sigue fallando' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByText('La reapertura ya fue decidida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aprobar' })).toBeEnabled();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('un doble clic envía la decisión una sola vez', async () => {
    const spy = vi.spyOn(reaperturas, 'decidir');
    renderRuta('/supervisor/solicitudes/SIG-00115/cerrar', 'SUPERVISOR');
    fireEvent.change(screen.getByLabelText('Motivo de la decisión *'), { target: { value: 'No procede' } });
    const rechazar = screen.getByRole('button', { name: 'Rechazar' });
    fireEvent.click(rechazar);
    fireEvent.click(rechazar);
    await screen.findByRole('status');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('el solicitante pide la reapertura y el supervisor la decide con el id devuelto', async () => {
    const { unmount } = renderRuta('/solicitudes/SIG-00118', 'SOLICITANTE');
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar reapertura' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Solicitar reapertura' }));
    await screen.findByText('Reapertura solicitada. El supervisor la está revisando.');
    expect(solicitud('SIG-00118')).toMatchObject({ reaperturaPendiente: true, reaperturaId: 2 });
    unmount();

    const spy = vi.spyOn(reaperturas, 'decidir');
    renderRuta('/supervisor/solicitudes/SIG-00118/cerrar', 'SUPERVISOR');
    fireEvent.change(screen.getByLabelText('Motivo de la decisión *'), { target: { value: 'Se revisará de nuevo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    await screen.findByRole('status');
    expect(spy).toHaveBeenCalledWith(118, 2, { decision: 'APROBAR', motivo: 'Se revisará de nuevo' });
    expect(solicitud('SIG-00118').estadoApi).toBe('EN_ATENCION');
  });
});

describe('Modo API: reaperturas', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it('el mapper toma reaperturaId solo si hay una reapertura pendiente', async () => {
    const { mapSolicitud } = await import('../services/mappers.js');
    expect(mapSolicitud({ id: 1, reaperturaPendiente: true, reaperturaId: 7 }).reaperturaId).toBe(7);
    expect(mapSolicitud({ id: 1, reaperturaPendiente: false, reaperturaId: 7 }).reaperturaId).toBeNull();
    expect(mapSolicitud({ id: 1 }).reaperturaId).toBeNull();
  });

  it('el panel muestra Aprobar y Rechazar también con la API real', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const { default: PanelReapertura } = await import('../components/PanelReapertura');
    const { ToastProvider: Proveedor } = await import('../components/Toast');
    render(<Proveedor><PanelReapertura solicitud={{ id: 1, reaperturaId: 3 }} onDecidida={() => {}} /></Proveedor>);
    expect(screen.getByRole('button', { name: 'Aprobar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rechazar' })).toBeInTheDocument();
  });

  it('decidir valida el motivo (obligatorio, hasta 250) y el id antes de llamar', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const api = await import('../services/reaperturas.js');
    await expect(api.decidir(9, 4, { decision: 'RECHAZAR', motivo: '  ' })).rejects.toThrow('motivo');
    await expect(api.decidir(9, 4, { decision: 'RECHAZAR', motivo: 'x'.repeat(251) })).rejects.toThrow('250');
    await expect(api.decidir(9, null, { decision: 'RECHAZAR', motivo: 'ok' })).rejects.toThrow('reapertura');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('solicitar hace POST sin cuerpo y decidir PUT con decisión y motivo', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(
      JSON.stringify({ id: 4, solicitudId: 9, estado: 'PENDIENTE' }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const api = await import('../services/reaperturas.js');

    await api.solicitar(9);
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/api\/solicitudes\/9\/reaperturas$/);
    expect(fetchSpy.mock.calls[0][1]).toMatchObject({ method: 'POST' });
    expect(fetchSpy.mock.calls[0][1].body).toBeUndefined();

    await api.decidir(9, 4, { decision: 'APROBAR', motivo: 'ok' });
    expect(fetchSpy.mock.calls[1][0]).toMatch(/\/api\/solicitudes\/9\/reaperturas\/4$/);
    expect(fetchSpy.mock.calls[1][1]).toMatchObject({ method: 'PUT' });
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toEqual({ decision: 'APROBAR', motivo: 'ok' });
  });

  it('la vista de reaperturas pendientes pide GET /api/solicitudes?reaperturaPendiente=true', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(
      JSON.stringify([]),
      { status: 200, headers: { 'content-type': 'application/json' } },
    ));
    const { getSolicitudes } = await import('../services/solicitudes.js');
    const { buscarVista, paramsDeVista } = await import('../routes/vistasRapidas.js');
    await getSolicitudes(paramsDeVista(buscarVista('SUPERVISOR', 'reaperturas')));
    expect(fetchSpy.mock.calls.some(([url]) => /\/api\/solicitudes\?reaperturaPendiente=true$/.test(url))).toBe(true);
  });
});
