// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { migasDePan } from '../routes/migas';

const SUBTITULO_REAPERTURA = 'El solicitante pidió reabrir el caso. Decide si vuelve a atención o sigue resuelto.';
const SUBTITULO_CIERRE = 'Verifica la solución técnica y evidencias antes de otorgar la conformidad formal.';
const supervisor = { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' };

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

/** AppLayout real (Header con migas) en modo mocks, con módulos recién cargados. */
async function renderConLayout(ruta) {
  vi.resetModules();
  const auth = await import('../hooks/useAuth');
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: supervisor, logout: () => {} });
  const { default: AppLayout } = await import('../components/AppLayout.jsx');
  const { default: RevisarCerrar } = await import('../solicitudes/RevisarCerrar.jsx');
  const { default: DetalleSolicitud } = await import('../solicitudes/DetalleSolicitud.jsx');
  const { default: BandejaSolicitudes } = await import('../solicitudes/BandejaSolicitudes.jsx');
  const { ToastProvider } = await import('../components/Toast');
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/supervisor/solicitudes" element={<BandejaSolicitudes />} />
            <Route path="/supervisor/solicitudes/:id/cerrar" element={<RevisarCerrar />} />
            <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const ultimaMiga = () => {
  const items = within(screen.getByRole('navigation', { name: 'Ruta de navegación' })).getAllByRole('listitem');
  return items.at(-1);
};

describe('migasDePan: etiqueta fijada por la página', () => {
  it('reemplaza solo la última miga y la deja sin enlace', () => {
    const migas = migasDePan('/supervisor/solicitudes/SIG-1/cerrar', '', 'SUPERVISOR', 'Revisar reapertura');
    expect(migas.map((m) => m.label)).toEqual(['Supervisión', 'Solicitudes', 'SIG-1', 'Revisar reapertura']);
    expect(migas.at(-1).to).toBeUndefined();
  });

  it('sin etiqueta conserva la de la ruta', () => {
    expect(migasDePan('/supervisor/solicitudes/SIG-1/cerrar', '', 'SUPERVISOR').at(-1).label).toBe('Revisar y cerrar');
  });
});

describe('RevisarCerrar con reapertura pendiente', () => {
  it('título, subtítulo y última miga son "Revisar reapertura"', async () => {
    await renderConLayout('/supervisor/solicitudes/SIG-00115/cerrar');
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar reapertura' })).toBeInTheDocument();
    expect(screen.getByText(SUBTITULO_REAPERTURA)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Revisar y cerrar solicitud' })).not.toBeInTheDocument();
    await waitFor(() => expect(ultimaMiga()).toHaveTextContent('Revisar reapertura'));
  });

  it('tras rechazar la reapertura vuelve a "Revisar y cerrar solicitud"', async () => {
    await renderConLayout('/supervisor/solicitudes/SIG-00115/cerrar');
    await screen.findByRole('heading', { level: 1, name: 'Revisar reapertura' });
    fireEvent.change(screen.getByLabelText('Motivo de la decisión *'), { target: { value: 'Se verificó en sitio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Rechazar' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar y cerrar solicitud' })).toBeInTheDocument();
    expect(screen.getByText(SUBTITULO_CIERRE)).toBeInTheDocument();
    await waitFor(() => expect(ultimaMiga()).toHaveTextContent('Revisar y cerrar'));
    expect(ultimaMiga()).not.toHaveTextContent('Revisar reapertura');
  });

  it('sin reapertura pendiente: "Revisar y cerrar solicitud" con su subtítulo y miga', async () => {
    await renderConLayout('/supervisor/solicitudes/SIG-00118/cerrar');
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar y cerrar solicitud' })).toBeInTheDocument();
    expect(screen.getByText(SUBTITULO_CIERRE)).toBeInTheDocument();
    expect(ultimaMiga()).toHaveTextContent('Revisar y cerrar');
  });
});

describe('Botones que llevan a la pantalla: coherentes con su título', () => {
  it('detalle: "Revisar reapertura" abre la pantalla "Revisar reapertura"', async () => {
    await renderConLayout('/solicitudes/SIG-00115');
    fireEvent.click(await screen.findByRole('button', { name: 'Revisar reapertura' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar reapertura' })).toBeInTheDocument();
  });

  it('detalle sin reapertura: "Revisar y cerrar" abre "Revisar y cerrar solicitud"', async () => {
    await renderConLayout('/solicitudes/SIG-00118');
    fireEvent.click(await screen.findByRole('button', { name: 'Revisar y cerrar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar y cerrar solicitud' })).toBeInTheDocument();
  });

  it('lista: la acción "Revisar reapertura" abre la pantalla "Revisar reapertura"', async () => {
    await renderConLayout('/supervisor/solicitudes?vista=reaperturas');
    const botones = await screen.findAllByRole('button', { name: 'Revisar reapertura' });
    fireEvent.click(botones[0]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Revisar reapertura' })).toBeInTheDocument();
    await waitFor(() => expect(ultimaMiga()).toHaveTextContent('Revisar reapertura'));
  });
});
