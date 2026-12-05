// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ToastProvider, useToast, DURACION_EXITO_MS } from '../components/Toast';

function Disparador() {
  const toast = useToast();
  return (
    <>
      <button type="button" onClick={() => toast.success('Usuario actualizado.')}>ok</button>
      <button type="button" onClick={() => toast.error('No se pudo guardar.')}>falla</button>
    </>
  );
}

const renderConProvider = () => render(<ToastProvider><Disparador /></ToastProvider>);

describe('ToastProvider', () => {
  afterEach(() => vi.useRealTimers());

  it('éxito: role="status" con aria-live="polite" y se cierra solo a los 4 s', () => {
    vi.useFakeTimers();
    renderConProvider();
    fireEvent.click(screen.getByRole('button', { name: 'ok' }));

    const toast = screen.getByRole('status');
    expect(toast).toHaveTextContent('Usuario actualizado.');
    expect(toast).toHaveAttribute('aria-live', 'polite');

    act(() => { vi.advanceTimersByTime(DURACION_EXITO_MS - 100); });
    expect(screen.getByRole('status')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('error: role="alert" y no se cierra solo', () => {
    vi.useFakeTimers();
    renderConProvider();
    fireEvent.click(screen.getByRole('button', { name: 'falla' }));

    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo guardar.');
    act(() => { vi.advanceTimersByTime(60000); });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('todos llevan un botón ✕ que lo cierra', () => {
    vi.useFakeTimers();
    renderConProvider();
    fireEvent.click(screen.getByRole('button', { name: 'falla' }));

    const cerrar = screen.getByRole('button', { name: 'Cerrar aviso' });
    expect(cerrar).toHaveClass('toast-cerrar');
    fireEvent.click(cerrar);
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('apila varios avisos en la región fija, sin tocar el contenido', () => {
    const { container } = renderConProvider();
    fireEvent.click(screen.getByRole('button', { name: 'ok' }));
    fireEvent.click(screen.getByRole('button', { name: 'falla' }));
    const region = container.querySelector('.toast-region');
    expect(region.children).toHaveLength(2);
  });

  it('sin provider, useToast no rompe la vista', () => {
    render(<Disparador />);
    expect(() => fireEvent.click(screen.getByRole('button', { name: 'ok' }))).not.toThrow();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
