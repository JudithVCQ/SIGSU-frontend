// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { faltaAvanzarA } from '../utils/cambioEstado';
import { prepararHistorial, esCambioDeEstado } from '../utils/historialEstados';
import ActividadSolicitud, { construirActividad } from '../components/ActividadSolicitud';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

const base = {
  id: 7,
  codigo: 'SOL-2026-000007',
  titulo: 'Proyector sin señal',
  descripcion: 'No detecta HDMI',
  ubicacion: 'Aula 205',
  categoriaId: 1, categoria: 'Mantenimiento',
  prioridadId: 1, prioridad: 'Alta',
  areaId: 1, area: 'TI',
  responsableId: null, responsable: 'Sin asignar',
  solicitanteId: 5, solicitante: 'Camila Rojas',
  creadoEn: '2026-11-13T15:00:00Z',
};
const conEstado = (estadoApi, estado, extra = {}) => ({ ...base, estadoApi, estado, ...extra });

async function modoApi() {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.resetModules();
  const solicitudes = await import('../services/solicitudes.js');
  const catalogos = await import('../services/catalogos.js');
  const usuarios = await import('../services/usuarios.js');
  const dashboard = await import('../services/dashboard.js');
  const auth = await import('../hooks/useAuth');
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
  vi.spyOn(solicitudes, 'getSolicitudesPorSolicitante').mockResolvedValue([]);
  return { solicitudes, catalogos, usuarios, dashboard };
}

async function renderEn(ruta, path, modulo) {
  const { ToastProvider } = await import('../components/Toast');
  const { default: Vista } = await import(modulo);
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes><Route path={path} element={<Vista />} /></Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

/* ───────── a) Sin llamadas duplicadas a PUT /estado ───────── */

describe('a) faltaAvanzarA', () => {
  it('solo es true si el estado actual va antes del destino', () => {
    expect(faltaAvanzarA('EN_EVALUACION', 'ASIGNADA')).toBe(true);
    expect(faltaAvanzarA('REGISTRADA', 'EN_EVALUACION')).toBe(true);
    expect(faltaAvanzarA('ASIGNADA', 'ASIGNADA')).toBe(false);
    expect(faltaAvanzarA('EN_ATENCION', 'ASIGNADA')).toBe(false);
    expect(faltaAvanzarA('EN_EVALUACION', 'EN_EVALUACION')).toBe(false);
    expect(faltaAvanzarA('ASIGNADA', 'EN_EVALUACION')).toBe(false);
    expect(faltaAvanzarA('', 'ASIGNADA')).toBe(false);
  });
});

describe('a) AsignarTecnico no repite PUT /estado', () => {
  async function asignar(recargada) {
    const s = await modoApi();
    vi.spyOn(s.solicitudes, 'getSolicitudAny')
      .mockResolvedValueOnce(conEstado('EN_EVALUACION', 'En evaluación'))
      .mockResolvedValue(recargada);
    const post = vi.spyOn(s.solicitudes, 'asignarTecnico').mockResolvedValue({ id: 1 });
    const cambiar = vi.spyOn(s.solicitudes, 'cambiarEstado').mockResolvedValue(conEstado('ASIGNADA', 'Asignada'));
    vi.spyOn(s.usuarios, 'getTecnicos').mockResolvedValue([{ id: 9, nombre: 'Diego Morales', correo: 'd@u.edu' }]);
    vi.spyOn(s.dashboard, 'getDashboard').mockResolvedValue({ porResponsable: [] });
    await renderEn('/supervisor/solicitudes/7/asignar', '/supervisor/solicitudes/:id/asignar', '../solicitudes/AsignarTecnico.jsx');
    fireEvent.click(await screen.findByRole('radio'));
    fireEvent.click(screen.getByRole('button', { name: 'Asignar técnico' }));
    const confirmar = await screen.findByRole('button', { name: 'Confirmar asignación' });
    fireEvent.click(confirmar);
    return { post, cambiar };
  }

  it('si la solicitud recargada ya está en ASIGNADA, no llama a PUT /estado', async () => {
    const { post, cambiar } = await asignar(conEstado('ASIGNADA', 'Asignada', { responsableId: 9, responsable: 'Diego Morales' }));
    expect(await screen.findByText(/Técnico asignado con éxito/)).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
    expect(cambiar).not.toHaveBeenCalled();
  });

  it('si ya avanzó más allá (EN_ATENCION), tampoco lo llama', async () => {
    const { cambiar } = await asignar(conEstado('EN_ATENCION', 'En atención', { responsableId: 9, responsable: 'Diego Morales' }));
    expect(await screen.findByText(/Técnico asignado con éxito/)).toBeInTheDocument();
    expect(cambiar).not.toHaveBeenCalled();
  });

  it('si sigue en EN_EVALUACION, lo llama una sola vez', async () => {
    const { cambiar } = await asignar(conEstado('EN_EVALUACION', 'En evaluación', { responsableId: 9, responsable: 'Diego Morales' }));
    expect(await screen.findByText(/Técnico asignado con éxito/)).toBeInTheDocument();
    expect(cambiar).toHaveBeenCalledTimes(1);
    expect(cambiar).toHaveBeenCalledWith(7, 'ASIGNADA', expect.any(Object));
  });

  it('reasignación en ASIGNADA: solo POST /asignaciones, nunca PUT /estado', async () => {
    const s = await modoApi();
    const asignada = conEstado('ASIGNADA', 'Asignada', { responsableId: 9, responsable: 'Diego Morales' });
    vi.spyOn(s.solicitudes, 'getSolicitudAny')
      .mockResolvedValueOnce(asignada)
      .mockResolvedValue({ ...asignada, responsableId: 10, responsable: 'Laura Díaz' });
    const post = vi.spyOn(s.solicitudes, 'asignarTecnico').mockResolvedValue({ id: 2 });
    const cambiar = vi.spyOn(s.solicitudes, 'cambiarEstado');
    vi.spyOn(s.usuarios, 'getTecnicos').mockResolvedValue([
      { id: 9, nombre: 'Diego Morales', correo: 'd@u.edu' },
      { id: 10, nombre: 'Laura Díaz', correo: 'l@u.edu' },
    ]);
    vi.spyOn(s.dashboard, 'getDashboard').mockResolvedValue({ porResponsable: [] });
    await renderEn('/supervisor/solicitudes/7/asignar', '/supervisor/solicitudes/:id/asignar', '../solicitudes/AsignarTecnico.jsx');
    fireEvent.click(await screen.findByRole('radio'));
    fireEvent.click(screen.getByRole('button', { name: 'Reasignar técnico' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Confirmar reasignación' }));
    expect(await screen.findByText(/Técnico reasignado/)).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
    expect(cambiar).not.toHaveBeenCalled();
  });
});

describe('a) ClasificarSolicitud no repite PUT /estado', () => {
  async function clasificar(respuesta) {
    const s = await modoApi();
    vi.spyOn(s.catalogos, 'getCategorias').mockResolvedValue([{ id: 1, nombre: 'Mantenimiento', activo: true }]);
    vi.spyOn(s.catalogos, 'getPrioridades').mockResolvedValue([{ id: 1, nombre: 'Alta', nivel: 1, activo: true }]);
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI', activo: true }]);
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValue(conEstado('REGISTRADA', 'Registrada'));
    const put = vi.spyOn(s.solicitudes, 'clasificarSolicitud').mockResolvedValue(respuesta);
    const cambiar = vi.spyOn(s.solicitudes, 'cambiarEstado').mockResolvedValue(conEstado('EN_EVALUACION', 'En evaluación'));
    await renderEn('/supervisor/solicitudes/7/clasificar', '/supervisor/solicitudes/:id/clasificar', '../solicitudes/ClasificarSolicitud.jsx');
    const guardar = await screen.findByRole('button', { name: /Guardar/ });
    fireEvent.click(guardar);
    fireEvent.click(guardar); // doble clic
    return { put, cambiar };
  }

  it('si la respuesta ya está en EN_EVALUACION, no llama a PUT /estado (y un doble clic no repite)', async () => {
    const { put, cambiar } = await clasificar(conEstado('EN_EVALUACION', 'En evaluación'));
    await waitFor(() => expect(put).toHaveBeenCalled());
    expect(await screen.findByRole('heading', { name: 'Clasificación guardada' })).toBeInTheDocument();
    expect(put).toHaveBeenCalledTimes(1);
    expect(cambiar).not.toHaveBeenCalled();
  });

  it('si la respuesta ya está más adelante (ASIGNADA), tampoco lo llama', async () => {
    const { cambiar } = await clasificar(conEstado('ASIGNADA', 'Asignada', { responsableId: 9, responsable: 'Diego Morales' }));
    expect(await screen.findByRole('heading', { name: 'Clasificación guardada' })).toBeInTheDocument();
    expect(cambiar).not.toHaveBeenCalled();
  });
});

/* ───────── b) Entradas sin cambio de estado ───────── */

const cambio = {
  id: 10, estadoOrigen: 'En evaluación', estadoDestino: 'Asignada', actorNombre: 'Ana Supervisora',
  observacion: 'Asignación de técnico', cambiadoEn: new Date('2026-11-14T15:30:10Z'), tiempo: '14 nov. 2026, 10:30',
};
const eventoSinCambio = {
  id: 11, estadoOrigen: '', estadoDestino: '', actorNombre: 'Ana Supervisora',
  observacion: 'Asignación de técnico', cambiadoEn: new Date('2026-11-14T15:30:12Z'), tiempo: '14 nov. 2026, 10:30',
};

describe('b) prepararHistorial', () => {
  it('reconoce los cambios reales de estado', () => {
    expect(esCambioDeEstado(cambio)).toBe(true);
    expect(esCambioDeEstado({ estadoOrigen: '', estadoDestino: 'Asignada' })).toBe(false);
    expect(esCambioDeEstado({ estadoOrigen: 'Asignada', estadoDestino: '' })).toBe(false);
    expect(esCambioDeEstado({ estadoOrigen: 'Asignada', estadoDestino: 'Asignada' })).toBe(false);
  });

  it('una entrada sin origen/destino o con los dos iguales es un evento titulado por la observación', () => {
    const [ev1, ev2] = prepararHistorial([
      { ...eventoSinCambio, observacion: 'Reasignación de técnico' },
      { id: 12, estadoOrigen: 'Asignada', estadoDestino: 'Asignada', actorNombre: 'Ana', observacion: 'Cambio de responsable', cambiadoEn: new Date('2026-11-15T15:00:00Z') },
    ]);
    expect(ev1).toMatchObject({ tipo: 'evento', titulo: 'Reasignación de técnico', autor: 'Ana Supervisora', detalle: '' });
    expect(ev1.titulo).not.toContain('→');
    expect(ev2).toMatchObject({ tipo: 'evento', titulo: 'Cambio de responsable' });
  });

  it('no duplica el evento idéntico al cambio de estado contiguo (actor, observación y hora)', () => {
    const lista = prepararHistorial([cambio, eventoSinCambio]);
    expect(lista).toHaveLength(1);
    expect(lista[0]).toMatchObject({ tipo: 'estado', titulo: 'En evaluación → Asignada', detalle: 'Asignación de técnico' });
  });

  it('sí lo muestra si cambia el actor, la observación o la hora', () => {
    expect(prepararHistorial([cambio, { ...eventoSinCambio, actorNombre: 'Otra persona' }])).toHaveLength(2);
    expect(prepararHistorial([cambio, { ...eventoSinCambio, observacion: 'Otra cosa' }])).toHaveLength(2);
    expect(prepararHistorial([cambio, { ...eventoSinCambio, cambiadoEn: new Date('2026-11-14T16:30:00Z') }])).toHaveLength(2);
  });

  it('en la Actividad, el evento no muestra flecha vacía: título, actor y fecha', () => {
    const eventos = construirActividad({
      solicitud: base,
      historial: [{ ...eventoSinCambio, observacion: 'Reasignación de técnico' }],
    });
    render(<ActividadSolicitud eventos={eventos} />);
    const item = screen.getByText('Reasignación de técnico').closest('li');
    expect(item).toHaveTextContent('Registrado por Ana Supervisora');
    expect(item).toHaveTextContent('14 nov. 2026, 10:30');
    expect(item.textContent).not.toContain('→');
  });
});

/* ───────── c) y d) Trazabilidad de RevisarCerrar ───────── */

describe('c/d) RevisarCerrar: trazabilidad cronológica con la línea de tiempo de la Actividad', () => {
  const historial = [
    // Llega desordenada a propósito: debe salir de lo más antiguo a lo más reciente
    { id: 3, estadoOrigen: 'En atención', estadoDestino: 'Resuelta', actorNombre: 'Diego Morales', observacion: 'Solución registrada', cambiadoEn: new Date('2026-11-16T15:00:00Z'), tiempo: '16 nov. 2026, 10:00' },
    { id: 1, estadoOrigen: 'En evaluación', estadoDestino: 'Asignada', actorNombre: 'Ana Supervisora', observacion: 'Asignación de técnico', cambiadoEn: new Date('2026-11-14T15:30:10Z'), tiempo: '14 nov. 2026, 10:30' },
    { id: 2, estadoOrigen: '', estadoDestino: '', actorNombre: 'Ana Supervisora', observacion: 'Asignación de técnico', cambiadoEn: new Date('2026-11-14T15:30:12Z'), tiempo: '14 nov. 2026, 10:30' },
    { id: 4, estadoOrigen: 'Asignada', estadoDestino: 'En atención', actorNombre: 'Diego Morales', observacion: 'Inicio', cambiadoEn: new Date('2026-11-15T15:00:00Z'), tiempo: '15 nov. 2026, 10:00' },
  ];

  async function abrir() {
    const s = await modoApi();
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValue(
      conEstado('RESUELTA', 'Resuelta', { responsableId: 9, responsable: 'Diego Morales', fecha: '13 nov. 2026', solucion: 'Cable cambiado' }),
    );
    vi.spyOn(s.solicitudes, 'getEvidencias').mockResolvedValue([]);
    vi.spyOn(s.solicitudes, 'getHistorial').mockResolvedValue(historial);
    await renderEn('/supervisor/solicitudes/SOL-2026-000007/cerrar', '/supervisor/solicitudes/:id/cerrar', '../solicitudes/RevisarCerrar.jsx');
    const titulo = await screen.findByRole('heading', { name: 'Trazabilidad del ciclo de atención' });
    const seccion = titulo.closest('section');
    await waitFor(() => expect(within(seccion).getByText('En atención → Resuelta')).toBeInTheDocument());
    return seccion;
  }

  it('c) de más antiguo a más reciente, con lo más nuevo abajo y sin el evento duplicado', async () => {
    const seccion = await abrir();
    const titulos = [...seccion.querySelectorAll('.actividad-item strong')].map((n) => n.textContent);
    expect(titulos).toEqual([
      'Solicitud registrada por Camila Rojas',
      'En evaluación → Asignada',
      'Asignada → En atención',
      'En atención → Resuelta',
    ]);
  });

  it('d) usa el mismo componente: lista con punto y check, último resaltado y fecha secundaria', async () => {
    const seccion = await abrir();
    expect(seccion).toHaveClass('actividad');
    const items = seccion.querySelectorAll('.actividad-lista > .actividad-item');
    expect(items).toHaveLength(4);
    expect(items[items.length - 1]).toHaveClass('actividad-ultimo');
    expect(items[1].querySelector('.actividad-punto svg')).not.toBeNull();
    expect(items[1]).toHaveTextContent('Registrado por Ana Supervisora');
    expect(items[1]).toHaveTextContent('Asignación de técnico');
    expect(items[1].querySelector('.actividad-fecha')).toHaveTextContent('14 nov. 2026, 10:30');
    // Ninguna flecha vacía: toda flecha tiene un estado a cada lado
    [...seccion.querySelectorAll('.actividad-item strong')]
      .map((n) => n.textContent)
      .filter((t) => t.includes('→'))
      .forEach((t) => expect(t).toMatch(/^\S.* → \S.*$/));
  });

  it('d) la línea vertical une los puntos sin cortes', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/solicitudes/solicitudes.css'), 'utf8');
    const regla = css.match(/\.actividad-item:not\(:last-child\)::before\s*\{([^}]*)\}/)[1];
    expect(regla).toMatch(/top:\s*16px/);
    expect(regla).toMatch(/bottom:\s*-16px/);
    expect(css).toMatch(/\.actividad-fecha\s*\{/);
  });
});

/* ───────── e) Subtítulo de Calificaciones bajas ───────── */

describe('e) Calificaciones bajas', () => {
  it('el subtítulo menciona la acción correctiva o la justificación', async () => {
    vi.resetModules();
    const auth = await import('../hooks/useAuth');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol: 'SUPERVISOR' } });
    await renderEn('/supervisor/revisiones', '/supervisor/revisiones', '../solicitudes/RevisionesCalificacion.jsx');
    expect(await screen.findByText('Revisa los casos con nota 1 o 2 y registra la acción correctiva o la justificación.')).toBeInTheDocument();
  });
});
