// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import * as calificacionesService from '../services/calificaciones.js';
import { resetCalificacionesMock } from '../mocks/calificaciones.js';
import CalificacionServicio from '../components/CalificacionServicio';
import { ToastProvider } from '../components/Toast';

const sinCalificar = { codigo: 'SIG-00118', estadoApi: 'RESUELTA', estado: 'Resuelta' };
const calificada   = { codigo: 'SIG-00115', estadoApi: 'RESUELTA', estado: 'Resuelta' }; // semilla: 5

describe('CalificacionServicio', () => {
  beforeEach(() => resetCalificacionesMock());
  afterEach(() => vi.restoreAllMocks());

  it('no renderiza nada si la solicitud no está resuelta ni cerrada', () => {
    const { container } = render(
      <CalificacionServicio solicitud={{ codigo: 'SIG-00129', estadoApi: 'ASIGNADA' }} puedeCalificar />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('el solicitante califica: botón deshabilitado sin puntaje y solo lectura tras enviar', async () => {
    render(<ToastProvider><CalificacionServicio solicitud={sinCalificar} puedeCalificar /></ToastProvider>);

    const enviar = await screen.findByRole('button', { name: 'Enviar calificación' });
    expect(enviar).toBeDisabled();

    fireEvent.click(screen.getByRole('radio', { name: '4 de 5' }));
    expect(enviar).toBeEnabled();

    fireEvent.change(screen.getByLabelText('Comentario (opcional)'), { target: { value: 'Muy amables' } });
    expect(screen.getByText('11/500')).toBeInTheDocument();

    fireEvent.click(enviar);

    // La confirmación es un toast de éxito
    expect(await screen.findByRole('status')).toHaveTextContent('¡Gracias por calificar el servicio!');
    expect(screen.getByRole('img', { name: '4 de 5' })).toBeInTheDocument();
    expect(screen.getByText('“Muy amables”')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar calificación' })).not.toBeInTheDocument();
  });

  it('muestra en solo lectura una calificación existente (supervisor)', async () => {
    render(<CalificacionServicio solicitud={calificada} puedeCalificar={false} />);
    expect(await screen.findByRole('img', { name: '5 de 5' })).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('indica que aún no hay calificación cuando el usuario no puede calificar', async () => {
    render(<CalificacionServicio solicitud={sinCalificar} puedeCalificar={false} />);
    expect(await screen.findByText('El solicitante aún no ha calificado este servicio.')).toBeInTheDocument();
  });

  it('en vista previa local avisa que la calificación se guarda solo en este navegador', async () => {
    vi.spyOn(calificacionesService, 'esVistaPreviaLocal').mockReturnValue(true);
    render(<CalificacionServicio solicitud={sinCalificar} puedeCalificar />);
    expect(await screen.findByText('Vista previa: la calificación se guarda solo en este navegador.')).toBeInTheDocument();
  });

  it('en modo mocks no muestra el aviso de vista previa', async () => {
    render(<CalificacionServicio solicitud={sinCalificar} puedeCalificar />);
    await screen.findByRole('button', { name: 'Enviar calificación' });
    expect(screen.queryByText(/Vista previa/)).not.toBeInTheDocument();
  });

  describe('plazo de 168 h tras el cierre', () => {
    const cierre = '2026-11-10T15:00:00Z';
    const cerradaSinNota = { codigo: 'SIG-00999', estadoApi: 'CERRADA', estado: 'Cerrada', cerradaEn: cierre };

    it('CERRADA dentro del plazo: muestra el formulario al dueño', async () => {
      const ahora = new Date('2026-11-16T15:00:00Z'); // 144 h después
      render(<CalificacionServicio solicitud={cerradaSinNota} puedeCalificar ahora={ahora} />);
      expect(await screen.findByRole('button', { name: 'Enviar calificación' })).toBeInTheDocument();
    });

    it('CERRADA fuera del plazo: "El plazo para calificar terminó" sin formulario', async () => {
      const ahora = new Date('2026-11-17T15:00:01Z'); // 168 h y 1 s después
      render(<CalificacionServicio solicitud={cerradaSinNota} puedeCalificar ahora={ahora} />);
      expect(await screen.findByText('El plazo para calificar terminó')).toBeInTheDocument();
      expect(screen.queryByRole('radio')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Enviar calificación' })).not.toBeInTheDocument();
    });

    it('fuera del plazo sigue mostrando una calificación ya registrada', async () => {
      // SIG-00115 tiene nota semilla 5
      const conNota = { ...cerradaSinNota, codigo: 'SIG-00115' };
      render(<CalificacionServicio solicitud={conNota} puedeCalificar ahora={new Date('2027-01-01T00:00:00Z')} />);
      expect(await screen.findByRole('img', { name: '5 de 5' })).toBeInTheDocument();
      expect(screen.queryByText('El plazo para calificar terminó')).not.toBeInTheDocument();
    });

    it('RESUELTA sin cerrar: se puede calificar aunque haya pasado mucho tiempo', async () => {
      render(<CalificacionServicio solicitud={sinCalificar} puedeCalificar ahora={new Date('2030-01-01T00:00:00Z')} />);
      expect(await screen.findByRole('button', { name: 'Enviar calificación' })).toBeInTheDocument();
    });
  });

  it('muestra error con "Reintentar" y recarga al pulsarlo', async () => {
    const spy = vi.spyOn(calificacionesService, 'getCalificacion')
      .mockRejectedValueOnce(new Error('Falla de red'))
      .mockResolvedValueOnce({ puntaje: 3, comentario: '', creadoEn: null });

    render(<CalificacionServicio solicitud={calificada} />);
    expect(await screen.findByText('No pudimos cargar la calificación. Inténtalo de nuevo.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByRole('img', { name: '3 de 5' })).toBeInTheDocument());
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
