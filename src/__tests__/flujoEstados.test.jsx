// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

// Solicitud tal como la devuelve mapSolicitud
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
const errorBackend = (message, status = 409) => Object.assign(new Error(message), { status, body: { message } });

/** Carga módulos en modo API real y devuelve los servicios para espiarlos. */
async function modoApi(rol = 'SUPERVISOR') {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.resetModules();
  const solicitudes = await import('../services/solicitudes.js');
  const catalogos   = await import('../services/catalogos.js');
  const usuarios    = await import('../services/usuarios.js');
  const dashboard   = await import('../services/dashboard.js');
  const auth        = await import('../hooks/useAuth');
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana Supervisora', rol } });
  vi.spyOn(solicitudes, 'getSolicitudesPorSolicitante').mockResolvedValue([]);
  return { solicitudes, catalogos, usuarios, dashboard };
}

async function renderEn(ruta, path, Componente) {
  // Tras resetModules, el provider debe salir del mismo módulo que usa la vista
  const { ToastProvider } = await import('../components/Toast');
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[ruta]}>
        <Routes>
          <Route path={path} element={<Componente />} />
          <Route path="*" element={<div>otra ruta</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('ClasificarSolicitud: paso a EN_EVALUACION', () => {
  async function preparar({ trasClasificar, cambiarEstadoImpl }) {
    const s = await modoApi();
    vi.spyOn(s.catalogos, 'getCategorias').mockResolvedValue([{ id: 1, nombre: 'Mantenimiento', activo: true }]);
    vi.spyOn(s.catalogos, 'getPrioridades').mockResolvedValue([{ id: 1, nombre: 'Alta', nivel: 1, activo: true }]);
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI', activo: true }]);
    vi.spyOn(s.solicitudes, 'getSolicitudAny')
      .mockResolvedValueOnce(conEstado('REGISTRADA', 'Registrada'))
      .mockResolvedValueOnce(trasClasificar);
    const clasificar = vi.spyOn(s.solicitudes, 'clasificarSolicitud').mockResolvedValue(trasClasificar);
    const cambiar = vi.spyOn(s.solicitudes, 'cambiarEstado').mockImplementation(cambiarEstadoImpl);
    const { default: ClasificarSolicitud } = await import('../solicitudes/ClasificarSolicitud.jsx');
    await renderEn('/supervisor/solicitudes/7/clasificar', '/supervisor/solicitudes/:id/clasificar', ClasificarSolicitud);
    fireEvent.click(await screen.findByRole('button', { name: /Guardar/ }));
    return { clasificar, cambiar };
  }

  it('si tras clasificar sigue en REGISTRADA, la pasa a EN_EVALUACION', async () => {
    const { clasificar, cambiar } = await preparar({
      trasClasificar: conEstado('REGISTRADA', 'Registrada'),
      cambiarEstadoImpl: async () => conEstado('EN_EVALUACION', 'En evaluación'),
    });
    expect(await screen.findByText(/Clasificación actualizada con éxito/)).toBeInTheDocument();
    expect(clasificar).toHaveBeenCalledTimes(1);
    expect(cambiar).toHaveBeenCalledWith(7, 'EN_EVALUACION', { observacion: 'Solicitud clasificada' });
    expect(screen.getByText(/Estado actual:/)).toHaveTextContent(/^Estado actual: En evaluación.$/);
  });

  it('no llama a PUT /estado si el backend ya la dejó en EN_EVALUACION', async () => {
    const { cambiar } = await preparar({
      trasClasificar: conEstado('EN_EVALUACION', 'En evaluación'),
      cambiarEstadoImpl: async () => { throw new Error('no debería llamarse'); },
    });
    expect(await screen.findByText(/Clasificación actualizada con éxito/)).toBeInTheDocument();
    expect(cambiar).not.toHaveBeenCalled();
  });

  it('si PUT /estado falla, avisa con el mensaje del backend y muestra el estado real', async () => {
    await preparar({
      trasClasificar: conEstado('REGISTRADA', 'Registrada'),
      cambiarEstadoImpl: async () => { throw errorBackend('Transición no permitida para el rol'); },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Solicitud clasificada, pero no se pudo actualizar el estado: Transición no permitida para el rol',
    );
    expect(screen.getByText(/Estado actual:/)).toHaveTextContent(/^Estado actual: Registrada.$/);
  });

  it('envía solo categoriaId, prioridadId y areaId y muestra el limiteResolucion devuelto', async () => {
    const s = await modoApi();
    vi.spyOn(s.catalogos, 'getCategorias').mockResolvedValue([{ id: 1, nombre: 'Mantenimiento', activo: true }]);
    vi.spyOn(s.catalogos, 'getPrioridades').mockResolvedValue([{ id: 1, codigo: 'ALTA', nombre: 'Alta', nivel: 1, activo: true }]);
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI', activo: true }]);
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValueOnce(conEstado('REGISTRADA', 'Registrada'));
    const clasificar = vi.spyOn(s.solicitudes, 'clasificarSolicitud').mockResolvedValue(
      conEstado('EN_EVALUACION', 'En evaluación', { limiteResolucion: '2026-11-26T22:00:00Z' }),
    );
    const { default: ClasificarSolicitud } = await import('../solicitudes/ClasificarSolicitud.jsx');
    await renderEn('/supervisor/solicitudes/7/clasificar', '/supervisor/solicitudes/:id/clasificar', ClasificarSolicitud);

    // Vista previa calculada en el front, rotulada como estimación
    expect(await screen.findByText('Estimado; el sistema lo confirma al guardar')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Guardar/ }));
    expect(await screen.findByText(/Clasificación actualizada con éxito/)).toBeInTheDocument();
    expect(clasificar).toHaveBeenCalledWith(7, { categoriaId: 1, prioridadId: 1, areaId: 1 });
    // 26 nov 22:00 UTC = 26 nov 17:00 en Lima
    const limite = screen.getByText(/Límite de resolución:/);
    expect(limite).toHaveTextContent(/26 nov\.? 2026/);
    expect(limite).toHaveTextContent(/5:00/);
  });
});

describe('ClasificarSolicitud: vista previa del límite (RN-012, RN-013)', () => {
  // Lunes 23 nov 08:00 en Lima; el límite provisional (MEDIA, 40 h) es el viernes 27 a las 17:00
  const creadoEn = '2026-11-23T13:00:00Z';
  const limiteMedia = '2026-11-27T22:00:00Z';

  async function abrirYElegirBaja(solicitud) {
    const s = await modoApi();
    vi.spyOn(s.catalogos, 'getCategorias').mockResolvedValue([{ id: 1, nombre: 'Mantenimiento', activo: true }]);
    vi.spyOn(s.catalogos, 'getPrioridades').mockResolvedValue([
      { id: 2, codigo: 'MEDIA', nombre: 'Media', nivel: 2, activo: true },
      { id: 3, codigo: 'BAJA', nombre: 'Baja', nivel: 3, activo: true },
    ]);
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI', activo: true }]);
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValue(solicitud);
    const { default: ClasificarSolicitud } = await import('../solicitudes/ClasificarSolicitud.jsx');
    await renderEn('/supervisor/solicitudes/7/clasificar', '/supervisor/solicitudes/:id/clasificar', ClasificarSolicitud);
    fireEvent.change(await screen.findByRole('combobox', { name: /^Prioridad/ }), { target: { value: '3' } });
    return document.querySelector('.limite-resolucion');
  }

  it('primera clasificación: Baja calcula desde creadoEn y extiende el límite de Media, sin aviso', async () => {
    const limite = await abrirYElegirBaja(conEstado('REGISTRADA', 'Registrada', {
      categoriaId: null, categoria: '', prioridadId: null, prioridad: '', areaId: null, area: '', creadoEn, limiteResolucion: limiteMedia,
    }));
    // registro + 72 h hábiles → jueves 3 dic 17:00
    expect(limite).toHaveTextContent(/3 dic\.? 2026/);
    expect(limite).toHaveTextContent(/5:00/);
    expect(screen.queryByText(/Una reclasificación solo puede adelantar el límite/)).not.toBeInTheDocument();
    expect(screen.getByText('Define la categoría, la prioridad y el área responsable. El plazo lo calcula el sistema.')).toBeInTheDocument();
  });

  it('reclasificación: Baja no extiende el límite actual y muestra el aviso', async () => {
    const limite = await abrirYElegirBaja(conEstado('EN_EVALUACION', 'En evaluación', {
      prioridadId: 2, prioridad: 'Media', creadoEn, limiteResolucion: limiteMedia,
    }));
    expect(limite).toHaveTextContent(/27 nov\.? 2026/);
    expect(screen.getByText('Una reclasificación solo puede adelantar el límite, nunca extenderlo.')).toBeInTheDocument();
    // Editar clasificación: el plazo no se edita, lo calcula el sistema
    expect(screen.getByText('Modifica la categoría, la prioridad o el área responsable. El plazo lo calcula el sistema.')).toBeInTheDocument();
    expect(screen.queryByText(/plazo estimado para la atención/)).not.toBeInTheDocument();
  });
});

describe('ClasificarSolicitud: después de guardar', () => {
  const prioridades = [
    { id: 1, codigo: 'ALTA', nombre: 'Alta', nivel: 1, activo: true },
    { id: 2, codigo: 'MEDIA', nombre: 'Media', nivel: 2, activo: true },
  ];

  async function abrir(solicitud, trasClasificar) {
    const s = await modoApi();
    vi.spyOn(s.catalogos, 'getCategorias').mockResolvedValue([{ id: 1, nombre: 'Mantenimiento', activo: true }]);
    vi.spyOn(s.catalogos, 'getPrioridades').mockResolvedValue(prioridades);
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI', activo: true }]);
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValue(solicitud);
    const clasificar = trasClasificar
      ? vi.spyOn(s.solicitudes, 'clasificarSolicitud').mockResolvedValue(trasClasificar)
      : null;
    const { default: ClasificarSolicitud } = await import('../solicitudes/ClasificarSolicitud.jsx');
    await renderEn('/supervisor/solicitudes/7/clasificar', '/supervisor/solicitudes/:id/clasificar', ClasificarSolicitud);
    return { clasificar };
  }

  it('al entrar a una ya clasificada: título "Editar clasificación" y formulario con sus valores', async () => {
    await abrir(conEstado('EN_EVALUACION', 'En evaluación', { prioridadId: 2, prioridad: 'Media' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Editar clasificación' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Prioridad/ })).toHaveValue('2');
    expect(screen.getByRole('button', { name: /Guardar cambios/ })).toBeInTheDocument();
  });

  it('tras guardar: título "Clasificación guardada", panel con tres acciones y sin formulario', async () => {
    await abrir(
      conEstado('EN_EVALUACION', 'En evaluación', { prioridadId: 2, prioridad: 'Media' }),
      conEstado('EN_EVALUACION', 'En evaluación', { prioridadId: 1, prioridad: 'Alta' }),
    );
    fireEvent.change(await screen.findByRole('combobox', { name: /^Prioridad/ }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar cambios/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Clasificación guardada' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Editar clasificación' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuar a asignar técnico' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Volver a la bandeja' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editar clasificación' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /^Prioridad/ })).not.toBeInTheDocument();
  });

  it('"Editar clasificación" vuelve a mostrar el formulario con los valores guardados', async () => {
    const { clasificar } = await abrir(
      conEstado('REGISTRADA', 'Registrada', {
        categoriaId: null, categoria: '', prioridadId: null, prioridad: '', areaId: null, area: '',
      }),
      conEstado('EN_EVALUACION', 'En evaluación', { prioridadId: 1, prioridad: 'Alta' }),
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Clasificar y priorizar solicitud' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: /^Categoría/ }), { target: { value: '1' } });
    fireEvent.change(screen.getByRole('combobox', { name: /^Prioridad/ }), { target: { value: '1' } });
    fireEvent.change(screen.getByRole('combobox', { name: /^Área/ }), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: /Guardar clasificación/ }));
    expect(clasificar).toHaveBeenCalledWith(7, { categoriaId: 1, prioridadId: 1, areaId: 1 });

    fireEvent.click(await screen.findByRole('button', { name: 'Editar clasificación' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Editar clasificación' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Categoría/ })).toHaveValue('1');
    expect(screen.getByRole('combobox', { name: /^Prioridad/ })).toHaveValue('1');
    expect(screen.getByRole('combobox', { name: /^Área/ })).toHaveValue('1');
    expect(screen.queryByRole('button', { name: 'Continuar a asignar técnico' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Guardar cambios/ })).toBeInTheDocument();
  });
});

describe('ClasificarSolicitud: aviso de límite ya vencido', () => {
  // Registro: lunes 23 nov 08:00 en Lima. BAJA (72 h hábiles) → jueves 3 dic 17:00 en Lima
  const creadoEn = '2026-11-23T13:00:00Z';
  const registrada = conEstado('REGISTRADA', 'Registrada', {
    categoriaId: null, categoria: '', prioridadId: null, prioridad: '', areaId: null, area: '', creadoEn,
  });
  const textoAviso = /^Este límite ya venció: se cuenta desde el registro \(.+\)\. La solicitud quedará marcada como vencida\.$/;

  afterEach(() => { vi.useRealTimers(); });

  async function abrir({ ahora, prioridad = { id: 3, codigo: 'BAJA', nombre: 'Baja', nivel: 3, activo: true }, trasClasificar }) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(ahora));
    const s = await modoApi();
    vi.spyOn(s.catalogos, 'getCategorias').mockResolvedValue([{ id: 1, nombre: 'Mantenimiento', activo: true }]);
    vi.spyOn(s.catalogos, 'getPrioridades').mockResolvedValue([prioridad]);
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI', activo: true }]);
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValue(registrada);
    if (trasClasificar) vi.spyOn(s.solicitudes, 'clasificarSolicitud').mockResolvedValue(trasClasificar);
    const { default: ClasificarSolicitud } = await import('../solicitudes/ClasificarSolicitud.jsx');
    await renderEn('/supervisor/solicitudes/7/clasificar', '/supervisor/solicitudes/:id/clasificar', ClasificarSolicitud);
    const combo = await screen.findByRole('combobox', { name: /^Prioridad/ });
    fireEvent.change(combo, { target: { value: String(prioridad.id) } });
    fireEvent.change(screen.getByRole('combobox', { name: /^Categoría/ }), { target: { value: '1' } });
    fireEvent.change(screen.getByRole('combobox', { name: /^Área/ }), { target: { value: '1' } });
  }

  it('vista previa vencida: muestra el límite y el aviso informativo con la fecha de registro', async () => {
    await abrir({ ahora: '2026-12-04T15:00:00Z' });
    expect(document.querySelector('.limite-resolucion')).toHaveTextContent(/3 dic\.? 2026/);
    const aviso = screen.getByText(textoAviso);
    expect(aviso).toHaveClass('aviso-neutro');
    expect(aviso).toHaveAttribute('role', 'status');
    expect(aviso).toHaveTextContent(/registro \(23 nov\.? 2026/);
    // Es un aviso, no un error
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('vista previa vigente: no muestra el aviso', async () => {
    await abrir({ ahora: '2026-12-01T15:00:00Z' });
    expect(document.querySelector('.limite-resolucion')).toHaveTextContent(/3 dic\.? 2026/);
    expect(screen.queryByText(textoAviso)).not.toBeInTheDocument();
  });

  it('límite devuelto por el backend ya vencido: muestra el aviso tras guardar', async () => {
    await abrir({
      ahora: '2026-12-01T15:00:00Z',
      trasClasificar: conEstado('EN_EVALUACION', 'En evaluación', { creadoEn, limiteResolucion: '2026-11-30T22:00:00Z' }),
    });
    expect(screen.queryByText(textoAviso)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Guardar/ }));
    expect(await screen.findByText(/Solicitud clasificada con éxito|Clasificación actualizada con éxito/)).toBeInTheDocument();
    expect(screen.getByText(/Límite de resolución:/)).toHaveTextContent(/30 nov\.? 2026/);
    expect(screen.getByText(textoAviso)).toHaveTextContent(/registro \(23 nov\.? 2026/);
  });
});

describe('AsignarTecnico: estado tras asignar', () => {
  async function preparar({ cambiarEstadoImpl }) {
    const s = await modoApi();
    vi.spyOn(s.solicitudes, 'getSolicitudAny')
      .mockResolvedValueOnce(conEstado('EN_EVALUACION', 'En evaluación'))
      .mockResolvedValue(conEstado('EN_EVALUACION', 'En evaluación', { responsableId: 9, responsable: 'Diego Morales' }));
    vi.spyOn(s.solicitudes, 'asignarTecnico').mockResolvedValue({ id: 1 });
    const cambiar = vi.spyOn(s.solicitudes, 'cambiarEstado').mockImplementation(cambiarEstadoImpl);
    vi.spyOn(s.usuarios, 'getTecnicos').mockResolvedValue([{ id: 9, nombre: 'Diego Morales', correo: 'diego@u.edu' }]);
    vi.spyOn(s.dashboard, 'getDashboard').mockResolvedValue({ porResponsable: [] });
    const { default: AsignarTecnico } = await import('../solicitudes/AsignarTecnico.jsx');
    await renderEn('/supervisor/solicitudes/7/asignar', '/supervisor/solicitudes/:id/asignar', AsignarTecnico);

    fireEvent.click(await screen.findByRole('radio'));
    fireEvent.click(screen.getByRole('button', { name: 'Asignar técnico' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar asignación' }));
    return { cambiar };
  }

  it('si PUT /estado falla, no se traga el error y muestra el estado real (no "Asignada")', async () => {
    const { cambiar } = await preparar({
      cambiarEstadoImpl: async () => { throw errorBackend('El técnico no pertenece al área'); },
    });
    const alerta = await screen.findByText(
      'Técnico asignado, pero no se pudo actualizar el estado: El técnico no pertenece al área',
    );
    expect(alerta).toBeInTheDocument();
    expect(cambiar).toHaveBeenCalledWith(7, 'ASIGNADA', expect.any(Object));
    expect(screen.getByText(/Estado actual:/).parentElement).toHaveTextContent('Estado actual: En evaluación');
    expect(screen.getByText(/Estado actual:/).parentElement).not.toHaveTextContent('Estado actual: Asignada');
  });

  it('si PUT /estado funciona, muestra el estado devuelto por el backend', async () => {
    await preparar({ cambiarEstadoImpl: async () => conEstado('ASIGNADA', 'Asignada') });
    expect(await screen.findByText(/Técnico asignado con éxito/)).toBeInTheDocument();
    expect(screen.getByText(/Estado actual:/).parentElement).toHaveTextContent('Estado actual: Asignada');
    expect(screen.getByText(/Estado actual:/).parentElement).not.toHaveTextContent('ASIGNADA');
  });
});

describe('AsignarTecnico: área sin técnicos', () => {
  it('ofrece "Ver técnicos de otras áreas", carga los activos sin areaId y muestra el área de cada uno', async () => {
    const s = await modoApi();
    vi.spyOn(s.solicitudes, 'getSolicitudAny').mockResolvedValue(conEstado('EN_EVALUACION', 'En evaluación'));
    vi.spyOn(s.dashboard, 'getDashboard').mockResolvedValue({ porResponsable: [] });
    vi.spyOn(s.catalogos, 'getAreas').mockResolvedValue([{ id: 1, nombre: 'TI' }, { id: 2, nombre: 'Mantenimiento' }]);
    const getTecnicos = vi.spyOn(s.usuarios, 'getTecnicos').mockImplementation(async (areaId) => (
      areaId
        ? []
        : [
          { id: 9, nombre: 'Diego Morales', correo: 'diego@u.edu', areaId: 2, activo: true },
          { id: 10, nombre: 'Inactivo Pérez', correo: 'ina@u.edu', areaId: 2, activo: false },
          { id: 11, nombre: 'Sin Área', correo: 'sa@u.edu', areaId: null, activo: true },
        ]
    ));
    const { default: AsignarTecnico } = await import('../solicitudes/AsignarTecnico.jsx');
    await renderEn('/supervisor/solicitudes/7/asignar', '/supervisor/solicitudes/:id/asignar', AsignarTecnico);

    expect(await screen.findByText('No se encontraron técnicos activos en esta área')).toBeInTheDocument();
    expect(getTecnicos).toHaveBeenCalledWith(1);

    fireEvent.click(screen.getByRole('button', { name: 'Ver técnicos de otras áreas' }));

    expect(await screen.findByText('Diego Morales')).toBeInTheDocument();
    expect(getTecnicos).toHaveBeenLastCalledWith();
    expect(screen.getByText('Área: Mantenimiento')).toBeInTheDocument();
    expect(screen.getByText('Área: Sin área asignada')).toBeInTheDocument();
    expect(screen.queryByText('Inactivo Pérez')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Técnicos activos de todas las áreas' })).toBeInTheDocument();
  });
});
