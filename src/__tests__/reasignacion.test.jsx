// @vitest-environment jsdom
// RF-016: reasignar técnico en Asignada o En atención, sin cambiar el estado ni los plazos.
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { esReasignable, esResponsableActual } from '../utils/reasignacion';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('utils/reasignacion', () => {
  it('solo con responsable y en Asignada o En atención', () => {
    expect(esReasignable({ estadoApi: 'ASIGNADA', responsableId: 9 })).toBe(true);
    expect(esReasignable({ estado: 'En atención', responsable: 'Diego Morales' })).toBe(true);
    expect(esReasignable({ estadoApi: 'ASIGNADA', responsableId: null, responsable: 'Sin asignar' })).toBe(false);
    ['REGISTRADA', 'EN_EVALUACION', 'RESUELTA', 'CERRADA'].forEach((estadoApi) => {
      expect(esReasignable({ estadoApi, responsableId: 9 })).toBe(false);
    });
    expect(esReasignable(null)).toBe(false);
  });

  it('reconoce al responsable actual solo por id, normalizando el tipo', () => {
    expect(esResponsableActual({ responsableId: 9 }, { id: 9 })).toBe(true);
    expect(esResponsableActual({ responsableId: '9' }, { id: 9 })).toBe(true);
    expect(esResponsableActual({ responsableId: 9 }, { id: ' 9 ' })).toBe(true);
    expect(esResponsableActual({ responsableId: 9 }, { id: 10 })).toBe(false);
    // Ni por nombre ni por área
    expect(esResponsableActual({ responsableId: 9, responsable: 'Diego Morales' }, { id: 10, nombre: 'Diego Morales' })).toBe(false);
    expect(esResponsableActual({ responsable: 'Diego Morales' }, { id: 101, nombre: 'Diego Morales' })).toBe(false);
    expect(esResponsableActual({ responsableId: 9, areaId: 1 }, { id: 10, areaId: 1 })).toBe(false);
    expect(esResponsableActual({ responsableId: null }, { id: null })).toBe(false);
  });
});

/* ───────── Modo mocks ───────── */

async function renderMocks(ruta) {
  const auth = await import('../hooks/useAuth');
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana', rol: 'SUPERVISOR' } });
  const { ToastProvider } = await import('../components/Toast');
  const { default: AsignarTecnico } = await import('../solicitudes/AsignarTecnico.jsx');
  const { default: DetalleSolicitud } = await import('../solicitudes/DetalleSolicitud.jsx');
  const { default: BandejaSolicitudes } = await import('../solicitudes/BandejaSolicitudes.jsx');
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path="/supervisor/solicitudes" element={<BandejaSolicitudes />} />
          <Route path="/supervisor/solicitudes/:id/asignar" element={<AsignarTecnico />} />
          <Route path="/solicitudes/:id" element={<DetalleSolicitud />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('Reasignar técnico (mocks)', () => {
  it('usa la pantalla de asignación con el título "Reasignar técnico" y sin el responsable actual', async () => {
    const { getSolicitudesMock } = await import('../mocks/solicitudes.js');
    const s = getSolicitudesMock().find((x) => x.codigo === 'SIG-00129');
    const original = { responsable: s.responsable, responsableId: s.responsableId };
    try {
      await renderMocks('/supervisor/solicitudes/SIG-00129/asignar');
      expect(screen.getByRole('heading', { name: 'Reasignar técnico' })).toBeInTheDocument();
      expect(screen.getByText(/Se excluye a Diego Morales/)).toBeInTheDocument();

      const nombres = screen.getAllByRole('radio').map((r) => r.closest('label').querySelector('strong').textContent);
      expect(nombres).toEqual(['Laura Díaz', 'Carlos Peña']);

      fireEvent.click(screen.getAllByRole('radio')[0]);
      fireEvent.click(screen.getByRole('button', { name: 'Reasignar técnico' }));
      const dialogo = screen.getByRole('dialog');
      expect(dialogo).toHaveTextContent('pasará de Diego Morales a Laura Díaz');
      expect(dialogo).toHaveTextContent('El estado (Asignada) y los plazos no cambian.');
      fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar reasignación' }));

      expect(await screen.findByRole('status')).toHaveTextContent('Técnico reasignado. Ahora el responsable es Laura Díaz.');
      expect(s).toMatchObject({ responsable: 'Laura Díaz', estadoApi: 'ASIGNADA', estado: 'Asignada' });
      expect(screen.getByText(/Estado actual:/).parentElement).toHaveTextContent('Estado actual: Asignada · Responsable: Laura Díaz');
    } finally {
      Object.assign(s, original);
    }
  });

  it('el detalle ofrece "Reasignar técnico" en Asignada y En atención, no en Resuelta', async () => {
    const { unmount } = await renderMocks('/solicitudes/SIG-00131');
    expect(screen.getByRole('button', { name: 'Reasignar técnico' })).toBeInTheDocument();
    unmount();
    const segundo = await renderMocks('/solicitudes/SIG-00129');
    expect(screen.getByRole('button', { name: 'Reasignar técnico' })).toBeInTheDocument();
    segundo.unmount();
    await renderMocks('/solicitudes/SIG-00118');
    expect(screen.queryByRole('button', { name: 'Reasignar técnico' })).not.toBeInTheDocument();
  });

  it('la lista ofrece "Reasignar técnico" en las filas asignadas o en atención', async () => {
    await renderMocks('/supervisor/solicitudes');
    const fila = screen.getByRole('row', { name: /Abrir SIG-00129/ });
    expect(within(fila).getByRole('button', { name: 'Reasignar técnico' })).toBeInTheDocument();
    const resuelta = screen.getByRole('row', { name: /Abrir SIG-00118/ });
    expect(within(resuelta).queryByRole('button', { name: 'Reasignar técnico' })).not.toBeInTheDocument();
  });
});

/* ───────── Modo API ───────── */

/**
 * Respuestas como las del backend (SolicitudResponse y UsuarioResponse, ids numéricos),
 * servidas por un fetch simulado: así también pasan por los mappers reales.
 */
function stubBackend({ tecnicosArea, tecnicosTodos }) {
  const solicitud = {
    id: 7, codigo: 'SOL-2026-000007', estado: 'ASIGNADA', titulo: 'Proyector', descripcion: 'Sin señal',
    ubicacion: 'Aula 205', solicitanteId: 5, solicitanteNombre: 'Camila Rojas',
    categoriaId: 1, categoriaNombre: 'Soporte', prioridadId: 1, prioridadNombre: 'Alta',
    areaId: 3, areaNombre: 'Secretaría Académica', responsableId: 9, responsableNombre: 'Diego Morales',
    creadoEn: '2026-12-01T15:00:00', reaperturaPendiente: false,
  };
  const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const u = String(url);
    if (/\/api\/solicitudes\/7$/.test(u)) return json(solicitud);
    if (/\/api\/usuarios\/tecnicos\?areaId=3$/.test(u)) return json(tecnicosArea);
    if (/\/api\/usuarios\/tecnicos$/.test(u)) return json(tecnicosTodos);
    if (/\/api\/areas$/.test(u)) return json([{ id: 1, nombre: 'TI', activo: true }, { id: 2, nombre: 'Mantenimiento', activo: true }]);
    if (/\/api\/dashboard/.test(u)) return json({ porResponsable: [] });
    return json([]);
  });
}

const usuarioApi = (id, nombres, apellidos, areaId) => ({
  id, nombres, apellidos, correo: `${nombres.toLowerCase()}@u.edu`, rol: 'TECNICO', areaId, activo: true,
});
const DIEGO = usuarioApi(9, 'Diego', 'Morales', 1);
const LAURA = usuarioApi(10, 'Laura', 'Díaz', 2);

describe('Reasignar técnico (datos del backend)', () => {
  it('área sin técnicos: "todas las áreas" muestra al técnico de otra área y solo excluye al responsable', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    stubBackend({ tecnicosArea: [], tecnicosTodos: [DIEGO, LAURA] });
    await renderMocks('/supervisor/solicitudes/7/asignar');

    expect(await screen.findByText('No se encontraron otros técnicos activos en esta área')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reasignar técnico' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Ver técnicos de otras áreas' }));
    expect(await screen.findByRole('heading', { name: 'Técnicos activos de todas las áreas' })).toBeInTheDocument();
    const radios = await screen.findAllByRole('radio');
    expect(radios).toHaveLength(1);
    expect(radios[0].closest('label')).toHaveTextContent('Laura Díaz');
    expect(radios[0].closest('label')).toHaveTextContent('Área: Mantenimiento');
    expect(screen.queryByText(/No hay otros técnicos activos/)).not.toBeInTheDocument();

    fireEvent.click(radios[0]);
    expect(screen.getByRole('button', { name: 'Reasignar técnico' })).toBeEnabled();
  });

  it('lista del área: excluye al responsable por id aunque otro técnico tenga el mismo nombre', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const homonimo = usuarioApi(11, 'Diego', 'Morales', 3);
    stubBackend({ tecnicosArea: [{ ...DIEGO, areaId: 3 }, homonimo], tecnicosTodos: [] });
    await renderMocks('/supervisor/solicitudes/7/asignar');

    const radios = await screen.findAllByRole('radio');
    expect(radios.map((r) => r.value)).toEqual(['11']);
  });

  it('si solo queda el responsable actual, no hay técnicos para elegir y el botón queda deshabilitado', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    stubBackend({ tecnicosArea: [], tecnicosTodos: [DIEGO] });
    await renderMocks('/supervisor/solicitudes/7/asignar');

    fireEvent.click(await screen.findByRole('button', { name: 'Ver técnicos de otras áreas' }));
    expect(await screen.findByText('No hay otros técnicos activos en ninguna área')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reasignar técnico' })).toBeDisabled();
  });
});

describe('Reasignar técnico (API)', () => {
  const enAtencion = {
    id: 7, codigo: 'SOL-7', titulo: 'Proyector', estadoApi: 'EN_ATENCION', estado: 'En atención',
    categoriaId: 1, categoria: 'TI', areaId: 1, area: 'TI', prioridad: 'Alta',
    responsableId: 9, responsable: 'Diego Morales',
  };

  it('hace POST /asignaciones, no cambia el estado y muestra el responsable nuevo', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const solicitudes = await import('../services/solicitudes.js');
    const usuarios = await import('../services/usuarios.js');
    const dashboard = await import('../services/dashboard.js');
    vi.spyOn(solicitudes, 'getSolicitudAny')
      .mockResolvedValueOnce(enAtencion)
      .mockResolvedValue({ ...enAtencion, responsableId: 10, responsable: 'Laura Díaz' });
    const asignar = vi.spyOn(solicitudes, 'asignarTecnico').mockResolvedValue({ id: 3 });
    const cambiar = vi.spyOn(solicitudes, 'cambiarEstado');
    vi.spyOn(usuarios, 'getTecnicos').mockResolvedValue([
      { id: 9, nombre: 'Diego Morales', correo: 'd@u.edu' },
      { id: 10, nombre: 'Laura Díaz', correo: 'l@u.edu' },
    ]);
    vi.spyOn(dashboard, 'getDashboard').mockResolvedValue({ porResponsable: [] });

    await renderMocks('/supervisor/solicitudes/7/asignar');
    expect(await screen.findByRole('heading', { name: 'Reasignar técnico' })).toBeInTheDocument();
    const radios = await screen.findAllByRole('radio');
    expect(radios).toHaveLength(1); // sin Diego Morales, el responsable actual
    fireEvent.click(radios[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Reasignar técnico' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar reasignación' }));

    expect(await screen.findByText(/Técnico reasignado/)).toBeInTheDocument();
    expect(asignar).toHaveBeenCalledWith(7, 10);
    expect(cambiar).not.toHaveBeenCalled();
    expect(screen.getByText(/Estado actual:/).parentElement).toHaveTextContent('Estado actual: En atención · Responsable: Laura Díaz');
  });

  it('si el backend rechaza la reasignación, muestra su mensaje', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const solicitudes = await import('../services/solicitudes.js');
    const usuarios = await import('../services/usuarios.js');
    const dashboard = await import('../services/dashboard.js');
    vi.spyOn(solicitudes, 'getSolicitudAny').mockResolvedValue(enAtencion);
    vi.spyOn(solicitudes, 'asignarTecnico').mockRejectedValue(
      Object.assign(new Error('x'), { status: 400, body: { message: 'El técnico está inactivo' } }),
    );
    vi.spyOn(usuarios, 'getTecnicos').mockResolvedValue([{ id: 10, nombre: 'Laura Díaz', correo: 'l@u.edu' }]);
    vi.spyOn(dashboard, 'getDashboard').mockResolvedValue({ porResponsable: [] });

    await renderMocks('/supervisor/solicitudes/7/asignar');
    fireEvent.click(await screen.findByRole('radio'));
    fireEvent.click(screen.getByRole('button', { name: 'Reasignar técnico' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar reasignación' }));
    expect(await screen.findByText('El técnico está inactivo')).toBeInTheDocument();
    expect(screen.getByText('Error en la reasignación')).toBeInTheDocument();
  });

  it('asignarTecnico envía POST /api/solicitudes/{id}/asignaciones y acepta 201', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(
      JSON.stringify({ id: 3, solicitudId: 7, tecnicoId: 10, tecnicoNombre: 'Laura Díaz', asignadaEn: '2026-12-04T15:00:00' }),
      { status: 201, headers: { 'content-type': 'application/json' } },
    ));
    const { asignarTecnico } = await import('../services/solicitudes.js');
    const asignacion = await asignarTecnico(7, 10);
    const [url, opciones] = fetchSpy.mock.calls[0];
    expect(url).toMatch(/\/api\/solicitudes\/7\/asignaciones$/);
    expect(opciones).toMatchObject({ method: 'POST' });
    expect(JSON.parse(opciones.body)).toEqual({ tecnicoId: 10 });
    expect(asignacion).toMatchObject({ tecnicoId: 10, tecnico: 'Laura Díaz' });
  });
});
