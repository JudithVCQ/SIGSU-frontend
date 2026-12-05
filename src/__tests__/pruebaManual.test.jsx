// @vitest-environment jsdom
// Errores encontrados en la prueba manual (comentarios en CERRADA, arrastrar evidencias,
// modal de duplicado).
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor, createEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import * as authHook from '../hooks/useAuth';
import * as solicitudesService from '../services/solicitudes.js';
import NuevaSolicitud from '../solicitudes/NuevaSolicitud';
import DetalleSolicitud from '../solicitudes/DetalleSolicitud';
import ModalDuplicado from '../components/ModalDuplicado';
import { ToastProvider } from '../components/Toast';

const conProveedores = (ruta, path, elemento) => (
  <ToastProvider>
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path={path} element={elemento} />
      </Routes>
    </MemoryRouter>
  </ToastProvider>
);

const usuario = (rol) => vi.spyOn(authHook, 'useAuth').mockReturnValue({ user: { id: 2, nombre: 'Ana', rol } });

afterEach(() => vi.restoreAllMocks());

describe('Comentarios: CERRADA es terminal', () => {
  it.each(['SUPERVISOR', 'SOLICITANTE'])('%s no ve el cuadro para comentar en una cerrada', (rol) => {
    usuario(rol);
    render(conProveedores('/solicitudes/SIG-00109', '/solicitudes/:id', <DetalleSolicitud />));
    expect(screen.getByText('La solicitud fue cerrada. El historial queda disponible.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Escribir comentario')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Comentar' })).not.toBeInTheDocument();
  });

  it('en una resuelta el cuadro sigue disponible', () => {
    usuario('SUPERVISOR');
    render(conProveedores('/solicitudes/SIG-00118', '/solicitudes/:id', <DetalleSolicitud />));
    expect(screen.getByLabelText('Escribir comentario')).toBeInTheDocument();
  });
});

describe('Evidencias: arrastrar y soltar', () => {
  const imagen = (nombre = 'foto.png', tipo = 'image/png', bytes = 1024) =>
    new File([new Uint8Array(bytes)], nombre, { type: tipo });
  const datos = (files) => ({ types: ['Files'], files, dropEffect: 'none' });

  const zona = () => {
    usuario('SOLICITANTE');
    render(conProveedores('/nueva', '/nueva', <NuevaSolicitud />));
    return screen.getByRole('button', { name: /Arrastra archivos aquí/ });
  };

  it('dragover y drop evitan que el navegador abra el archivo', () => {
    const boton = zona();
    const sobre = createEvent.dragOver(boton, { dataTransfer: datos([]) });
    fireEvent(boton, sobre);
    expect(sobre.defaultPrevented).toBe(true);
    const soltar = createEvent.drop(boton, { dataTransfer: datos([imagen()]) });
    fireEvent(boton, soltar);
    expect(soltar.defaultPrevented).toBe(true);
  });

  it('muestra un estado visual mientras se arrastra encima y lo quita al salir', () => {
    const boton = zona();
    fireEvent.dragEnter(boton, { dataTransfer: datos([]) });
    expect(boton).toHaveClass('arrastrando');
    expect(boton).toHaveTextContent('Suelta los archivos para adjuntarlos');
    fireEvent.dragLeave(boton, { dataTransfer: datos([]) });
    expect(boton).not.toHaveClass('arrastrando');
    expect(boton).toHaveTextContent('Arrastra archivos aquí');
  });

  it('al soltar agrega los archivos válidos con las mismas validaciones que al seleccionar', () => {
    const boton = zona();
    fireEvent.dragEnter(boton, { dataTransfer: datos([]) });
    fireEvent.drop(boton, {
      dataTransfer: datos([
        imagen('aula.png'),
        imagen('notas.txt', 'text/plain'),
        imagen('grande.jpg', 'image/jpeg', 6 * 1024 * 1024),
      ]),
    });
    expect(boton).not.toHaveClass('arrastrando');
    expect(screen.getByText('aula.png')).toBeInTheDocument();
    expect(screen.queryByText('notas.txt')).not.toBeInTheDocument();
    expect(screen.queryByText('grande.jpg')).not.toBeInTheDocument();
    // Se informa el último archivo rechazado, igual que al seleccionar
    expect(screen.getByText('El archivo "grande.jpg" supera el límite de 5 MB.')).toBeInTheDocument();
  });

  it('respeta el máximo de archivos', () => {
    const boton = zona();
    fireEvent.drop(boton, { dataTransfer: datos(['a', 'b', 'c', 'd'].map((n) => imagen(`${n}.png`))) });
    expect(screen.getByText('c.png')).toBeInTheDocument();
    expect(screen.queryByText('d.png')).not.toBeInTheDocument();
  });

  it('ignora lo que no son archivos (ej. texto arrastrado)', () => {
    const boton = zona();
    fireEvent.dragEnter(boton, { dataTransfer: { types: ['text/plain'], files: [] } });
    expect(boton).not.toHaveClass('arrastrando');
  });
});

describe('Modal de duplicado', () => {
  const solicitud = { id: 133, codigo: 'SIG-00133', titulo: 'Proyector' };
  const principal = { id: 131, codigo: 'SIG-00131', titulo: 'Proyector aula 205' };

  const abrir = () => {
    const onConfirmado = vi.fn();
    render(
      <ToastProvider>
        <ModalDuplicado solicitud={solicitud} principal={principal} onCancelar={() => {}} onConfirmado={onConfirmado} />
      </ToastProvider>,
    );
    const dialogo = screen.getByRole('dialog', { name: 'Marcar como duplicada' });
    fireEvent.change(within(dialogo).getByLabelText('Motivo *'), { target: { value: 'Mismo caso' } });
    return { dialogo, onConfirmado };
  };

  it('el error del backend se muestra dentro del modal, no como toast', async () => {
    vi.spyOn(solicitudesService, 'confirmarDuplicado').mockRejectedValue(
      Object.assign(new Error('x'), { status: 400, body: { message: 'La principal no es del mismo solicitante' } }),
    );
    const { dialogo, onConfirmado } = abrir();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar duplicado' }));

    expect(await within(dialogo).findByText('La principal no es del mismo solicitante')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument(); // sin toast
    expect(screen.getAllByText('La principal no es del mismo solicitante')).toHaveLength(1);
    expect(within(dialogo).getByRole('button', { name: 'Confirmar duplicado' })).toBeEnabled();
    expect(onConfirmado).not.toHaveBeenCalled();
  });

  it('deshabilita el botón mientras se envía y un doble clic envía una sola vez', async () => {
    let resolver;
    const spy = vi.spyOn(solicitudesService, 'confirmarDuplicado')
      .mockImplementation(() => new Promise((r) => { resolver = r; }));
    const { dialogo, onConfirmado } = abrir();
    const boton = within(dialogo).getByRole('button', { name: 'Confirmar duplicado' });
    fireEvent.click(boton);
    fireEvent.click(boton);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(within(dialogo).getByRole('button', { name: 'Guardando…' })).toBeDisabled();

    resolver({});
    await waitFor(() => expect(onConfirmado).toHaveBeenCalledTimes(1));
  });
});

describe('Panel de otras solicitudes: texto del enlace', () => {
  it('dice cuál se cierra: "Cerrar esta solicitud como duplicada de SIG-…"', async () => {
    usuario('SUPERVISOR');
    render(conProveedores('/solicitudes/SIG-00133', '/solicitudes/:id', <DetalleSolicitud />));
    expect(await screen.findByRole('button', { name: 'Cerrar esta solicitud como duplicada de SIG-00131' }))
      .toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Marcar esta como duplicada/ })).not.toBeInTheDocument();
  });
});
