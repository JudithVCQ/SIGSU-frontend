// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import * as calificacionesService from '../services/calificaciones.js';
import { resetCalificacionesMock } from '../mocks/calificaciones.js';
import CalificacionServicio from '../components/CalificacionServicio';
import { ToastProvider } from '../components/Toast';

const sinCalificar = { id: 118, codigo: 'SIG-00118', estadoApi: 'RESUELTA', estado: 'Resuelta' };
const calificada   = { id: 115, codigo: 'SIG-00115', estadoApi: 'RESUELTA', estado: 'Resuelta' }; // semilla: 5

const renderizar = (props) => render(<ToastProvider><CalificacionServicio {...props} /></ToastProvider>);

describe('CalificacionServicio', () => {
  beforeEach(() => resetCalificacionesMock());
  afterEach(() => vi.restoreAllMocks());

  it('no renderiza nada si la solicitud no está resuelta ni cerrada', () => {
    render(<CalificacionServicio solicitud={{ id: 129, estadoApi: 'ASIGNADA' }} puedeCalificar />);
    expect(screen.queryByText('Calificación del servicio')).not.toBeInTheDocument();
  });

  it('califica: botón deshabilitado sin nota y solo lectura tras enviar', async () => {
    renderizar({ solicitud: sinCalificar, puedeCalificar: true });

    const enviar = await screen.findByRole('button', { name: 'Enviar calificación' });
    expect(enviar).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: '4 de 5' }));
    expect(enviar).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Comentario (opcional)'), { target: { value: 'Muy amables' } });
    expect(screen.getByText('11/500')).toBeInTheDocument();

    fireEvent.click(enviar);

    expect(await screen.findByRole('status')).toHaveTextContent('¡Gracias por calificar el servicio!');
    expect(screen.getByRole('img', { name: '4 de 5' })).toBeInTheDocument();
    expect(screen.getByText('“Muy amables”')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar calificación' })).not.toBeInTheDocument();
  });

  it('edita dentro del plazo y muestra el historial de versiones', async () => {
    renderizar({ solicitud: calificada, puedeCalificar: true });

    fireEvent.click(await screen.findByRole('button', { name: 'Editar calificación' }));
    expect(screen.getByRole('radio', { name: '5 de 5' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: '2 de 5' }));
    fireEvent.change(screen.getByLabelText('Comentario (opcional)'), { target: { value: 'Volvió a fallar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Calificación actualizada.');
    const historial = screen.getByRole('list', { name: 'Historial de versiones' });
    const versiones = within(historial).getAllByRole('listitem');
    expect(versiones).toHaveLength(2);
    expect(within(versiones[0]).getByRole('img', { name: '2 de 5' })).toBeInTheDocument();
    expect(within(versiones[0]).getByText('Volvió a fallar')).toBeInTheDocument();
    expect(within(versiones[1]).getByRole('img', { name: '5 de 5' })).toBeInTheDocument();
  });

  it('los errores del backend salen en un toast con su mensaje', async () => {
    vi.spyOn(calificacionesService, 'registrar').mockRejectedValue(
      Object.assign(new Error('No tienes permisos para realizar esta acción.'), {
        status: 403, body: { message: 'Solo el solicitante puede calificar' },
      }),
    );
    renderizar({ solicitud: sinCalificar, puedeCalificar: true });
    fireEvent.click(await screen.findByRole('radio', { name: '3 de 5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar calificación' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Solo el solicitante puede calificar');
  });

  it('solo lectura para quien no puede calificar', async () => {
    renderizar({ solicitud: calificada, puedeCalificar: false });
    expect(await screen.findByRole('img', { name: '5 de 5' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar calificación' })).not.toBeInTheDocument();
  });

  it('indica que aún no hay calificación cuando el usuario no puede calificar', async () => {
    renderizar({ solicitud: sinCalificar, puedeCalificar: false });
    expect(await screen.findByText('El solicitante aún no ha calificado este servicio.')).toBeInTheDocument();
  });

  it('con una reapertura pendiente no se puede calificar ni editar', async () => {
    renderizar({ solicitud: { ...calificada, reaperturaPendiente: true }, puedeCalificar: true });
    expect(await screen.findByText(/mientras se revisa la reapertura/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar calificación' })).not.toBeInTheDocument();
  });

  it('reabierta y en atención: la nota se ve en solo lectura', async () => {
    renderizar({
      solicitud: { ...calificada, estadoApi: 'EN_ATENCION', estado: 'En atención', calificacion: { nota: 5 } },
      puedeCalificar: true,
    });
    expect(await screen.findByRole('img', { name: '5 de 5' })).toBeInTheDocument();
    expect(screen.getByText('La calificación se podrá editar cuando el caso vuelva a resolverse')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar calificación' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByText('El plazo para calificar terminó')).not.toBeInTheDocument();
  });

  it('muestra la etiqueta de la escala al elegir, junto a las estrellas y en el historial', async () => {
    renderizar({ solicitud: calificada, puedeCalificar: true });
    expect(await screen.findByText('Muy satisfecho')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Editar calificación' }));
    const etiquetas = ['Muy insatisfecho', 'Insatisfecho', 'Neutral', 'Satisfecho', 'Muy satisfecho'];
    etiquetas.forEach((etiqueta, i) => {
      fireEvent.click(screen.getByRole('radio', { name: `${i + 1} de 5` }));
      expect(screen.getByText(etiqueta)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('radio', { name: '2 de 5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    const historial = await screen.findByRole('list', { name: 'Historial de versiones' });
    const [vigente, anterior] = within(historial).getAllByRole('listitem');
    expect(vigente).toHaveTextContent('Insatisfecho');
    expect(anterior).toHaveTextContent('Muy satisfecho');
  });

  it('no muestra avisos de vista previa', async () => {
    renderizar({ solicitud: sinCalificar, puedeCalificar: true });
    await screen.findByRole('button', { name: 'Enviar calificación' });
    expect(screen.queryByText(/Vista previa/)).not.toBeInTheDocument();
  });

  describe('plazo de 168 h tras el cierre', () => {
    const cierre = '2026-11-10T15:00:00Z';
    const cerrada = (id) => ({ id, estadoApi: 'CERRADA', estado: 'Cerrada', cerradaEn: cierre });

    it('CERRADA dentro del plazo: muestra el formulario al dueño', async () => {
      renderizar({ solicitud: cerrada(999), puedeCalificar: true, ahora: new Date('2026-11-16T15:00:00Z') });
      expect(await screen.findByRole('button', { name: 'Enviar calificación' })).toBeInTheDocument();
    });

    it('CERRADA fuera del plazo y sin nota: aviso sin formulario', async () => {
      renderizar({ solicitud: cerrada(999), puedeCalificar: true, ahora: new Date('2026-11-17T15:00:01Z') });
      expect(await screen.findByText('El plazo para calificar terminó')).toBeInTheDocument();
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Enviar calificación' })).not.toBeInTheDocument();
    });

    it('fuera del plazo con nota: solo lectura con el aviso', async () => {
      renderizar({ solicitud: cerrada(115), puedeCalificar: true, ahora: new Date('2027-01-01T00:00:00Z') });
      expect(await screen.findByRole('img', { name: '5 de 5' })).toBeInTheDocument();
      expect(screen.getByText('El plazo para calificar terminó')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Editar calificación' })).not.toBeInTheDocument();
    });
  });

  it('muestra error con "Reintentar" y recarga al pulsarlo', async () => {
    const spy = vi.spyOn(calificacionesService, 'consultar')
      .mockRejectedValueOnce(new Error('Falla de red'))
      .mockResolvedValueOnce({ nota: 3, comentario: '', creadoEn: null, historial: [] });

    renderizar({ solicitud: calificada });
    expect(await screen.findByText('No pudimos cargar la calificación. Inténtalo de nuevo.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByRole('img', { name: '3 de 5' })).toBeInTheDocument());
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
