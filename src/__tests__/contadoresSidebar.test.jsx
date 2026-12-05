// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

const EVENTO = 'sigsu:solicitudes';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

/** Escucha el aviso de cambio y devuelve el espía. */
function escucharAviso() {
  const listener = vi.fn();
  window.addEventListener(EVENTO, listener);
  return { listener, quitar: () => window.removeEventListener(EVENTO, listener) };
}

/**
 * Modo mocks: Sidebar y una vista en el mismo árbol, con módulos recién cargados
 * (los mocks en memoria no se comparten con otras pruebas).
 */
async function sidebarConVista(user, ruta, path, vista) {
  vi.resetModules();
  const auth = await import('../hooks/useAuth');
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user });
  const { default: Sidebar } = await import('../components/Sidebar.jsx');
  const { NAV_BY_ROLE } = await import('../routes/navConfig.js');
  const { ToastProvider } = await import('../components/Toast');
  const { default: Vista } = await import(vista);
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Sidebar user={user} items={NAV_BY_ROLE[user.rol]} logout={() => {}} onAlternar={() => {}} />
        <Routes>
          <Route path={path} element={<Vista />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
  const vistas = screen.getByRole('group', { name: 'Vistas rápidas' });
  return (nombre) => within(vistas).getByRole('link', { name: new RegExp(`^${nombre}`) });
}

describe('Contadores del sidebar tras cada acción (mismo aviso para todos los roles)', () => {
  it('técnico: al iniciar la atención y al resolver, los contadores se actualizan sin recargar', async () => {
    const enlace = await sidebarConVista(
      { id: 9, nombre: 'Diego Morales', rol: 'TECNICO' },
      '/tecnico/atencion/SIG-00129',
      '/tecnico/atencion/:id',
      '../solicitudes/AtencionSolicitud.jsx',
    );
    await waitFor(() => expect(enlace('Por iniciar')).toHaveTextContent('Por iniciar2 solicitudes'));
    expect(enlace('En atención')).toHaveTextContent('En atención1 solicitudes');
    expect(enlace('Resueltas')).toHaveTextContent('Resueltas1 solicitudes');

    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar atención' }));
    await waitFor(() => expect(enlace('Por iniciar')).toHaveTextContent('Por iniciar1 solicitudes'));
    expect(enlace('En atención')).toHaveTextContent('En atención2 solicitudes');

    fireEvent.change(screen.getByLabelText(/Detalle de la solución aplicada/), {
      target: { value: 'Se reemplazó el cable HDMI y se probó la proyección.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como Resuelta' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar resolución' }));
    await waitFor(() => expect(enlace('En atención')).toHaveTextContent('En atención1 solicitudes'));
    expect(enlace('Resueltas')).toHaveTextContent('Resueltas2 solicitudes');
  });

  it('supervisor: al cerrar una resuelta, "Por cerrar" baja sin recargar', async () => {
    const enlace = await sidebarConVista(
      { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' },
      '/supervisor/solicitudes/SIG-00118/cerrar',
      '/supervisor/solicitudes/:id/cerrar',
      '../solicitudes/RevisarCerrar.jsx',
    );
    await waitFor(() => expect(enlace('Por cerrar')).toHaveTextContent('Por cerrar1 solicitudes'));

    fireEvent.click(await screen.findByRole('button', { name: 'Cerrar solicitud formalmente' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Aprobar y cerrar' }));
    await waitFor(() => expect(enlace('Por cerrar')).toHaveTextContent('Por cerrar0 solicitudes'));
  });

  it('el Sidebar deja de escuchar el aviso al desmontarse', async () => {
    vi.resetModules();
    const solicitudes = await import('../routes/vistasRapidas');
    const { default: Sidebar } = await import('../components/Sidebar.jsx');
    const contar = vi.spyOn(solicitudes, 'contarVistas');
    const user = { id: 9, nombre: 'Diego Morales', rol: 'TECNICO' };
    const { unmount } = render(
      <MemoryRouter><Sidebar user={user} items={[]} logout={() => {}} onAlternar={() => {}} /></MemoryRouter>,
    );
    await waitFor(() => expect(contar).toHaveBeenCalledTimes(1));
    unmount();
    window.dispatchEvent(new Event(EVENTO));
    expect(contar).toHaveBeenCalledTimes(1);
  });
});

describe('Avisos de cambio en modo API', () => {
  async function modoApi() {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const api = await import('../services/apiClient.js');
    const catalogos = await import('../services/catalogos.js');
    vi.spyOn(catalogos, 'getPrioridadesCache').mockResolvedValue([]);
    return api;
  }

  it('servicios que cambian estados avisan: reapertura, decisión, revisión y duplicado', async () => {
    const api = await modoApi();
    vi.spyOn(api, 'apiPost').mockResolvedValue({ id: 1 });
    vi.spyOn(api, 'apiPut').mockResolvedValue({ id: 1 });
    const reaperturas = await import('../services/reaperturas.js');
    const revisiones = await import('../services/revisiones.js');
    const solicitudes = await import('../services/solicitudes.js');
    const { listener, quitar } = escucharAviso();

    await reaperturas.solicitar(7);
    expect(listener).toHaveBeenCalledTimes(1);
    await reaperturas.decidir(7, 3, { decision: 'APROBAR', motivo: 'Persiste la falla' });
    expect(listener).toHaveBeenCalledTimes(2);
    await revisiones.cerrar(4, { causa: 'Demora', accion: 'Seguimiento diario' });
    expect(listener).toHaveBeenCalledTimes(3);
    await solicitudes.confirmarDuplicado(8, { solicitudPrincipalId: 7, motivo: 'Mismo proyector' });
    expect(listener).toHaveBeenCalledTimes(4);
    quitar();
  });

  it('si el backend rechaza la acción, no avisa', async () => {
    const api = await modoApi();
    vi.spyOn(api, 'apiPost').mockRejectedValue(new Error('Conflicto'));
    const reaperturas = await import('../services/reaperturas.js');
    const { listener, quitar } = escucharAviso();
    await expect(reaperturas.solicitar(7)).rejects.toThrow('Conflicto');
    expect(listener).not.toHaveBeenCalled();
    quitar();
  });

  it('técnico: iniciar la atención con la API avisa al sidebar', async () => {
    await modoApi();
    const solicitudes = await import('../services/solicitudes.js');
    const auth = await import('../hooks/useAuth');
    const tecnico = { id: 9, nombre: 'Diego Morales', rol: 'TECNICO' };
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: tecnico });
    const datos = {
      id: 7, codigo: 'SOL-2026-000007', titulo: 'Proyector sin señal', descripcion: 'No detecta HDMI',
      ubicacion: 'Aula 205', responsableId: 9, responsable: 'Diego Morales',
    };
    vi.spyOn(solicitudes, 'getSolicitudByCodigo').mockResolvedValue({ ...datos, estadoApi: 'ASIGNADA', estado: 'Asignada' });
    vi.spyOn(solicitudes, 'getSeguimientos').mockResolvedValue([]);
    vi.spyOn(solicitudes, 'getEvidencias').mockResolvedValue([]);
    vi.spyOn(solicitudes, 'cambiarEstado').mockResolvedValue({ ...datos, estadoApi: 'EN_ATENCION', estado: 'En atención' });
    vi.spyOn(solicitudes, 'addSeguimiento').mockResolvedValue({ id: 1, texto: 'Inició', nombre: 'Diego Morales' });
    const { default: AtencionSolicitud } = await import('../solicitudes/AtencionSolicitud.jsx');
    const { listener, quitar } = escucharAviso();
    render(
      <MemoryRouter initialEntries={['/tecnico/atencion/SOL-2026-000007']}>
        <Routes><Route path="/tecnico/atencion/:id" element={<AtencionSolicitud />} /></Routes>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar atención' }));
    await waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
    quitar();
  });
});
