// @vitest-environment jsdom
import React, { useRef } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import { useTrampaFoco } from '../hooks/useTrampaFoco';
import { NAV_BY_ROLE } from '../routes/navConfig';

const usuario = { id: 1, nombre: 'Ana Pérez', rol: 'TECNICO' };

describe('Header (móvil)', () => {
  it('muestra la hamburguesa con aria-label y aria-expanded solo si hay manejador', () => {
    const abrir = vi.fn();
    const { rerender } = render(
      <MemoryRouter><Header rol="TECNICO" onAbrirMenu={abrir} menuAbierto={false} /></MemoryRouter>,
    );
    const boton = screen.getByRole('button', { name: 'Abrir menú' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(boton);
    expect(abrir).toHaveBeenCalledTimes(1);

    rerender(<MemoryRouter><Header rol="TECNICO" onAbrirMenu={abrir} menuAbierto /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute('aria-expanded', 'true');

    rerender(<MemoryRouter><Header rol="TECNICO" /></MemoryRouter>);
    expect(screen.queryByRole('button', { name: 'Abrir menú' })).not.toBeInTheDocument();
  });
});

describe('Sidebar como drawer', () => {
  it('abierto es un diálogo con botón para cerrar', () => {
    const cerrar = vi.fn();
    render(
      <MemoryRouter>
        <Sidebar user={usuario} items={NAV_BY_ROLE.TECNICO} logout={() => {}} modo="drawer" abierto onCerrar={cerrar} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('dialog', { name: 'Menú' })).toHaveAttribute('aria-modal', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar menú' }));
    expect(cerrar).toHaveBeenCalledTimes(1);
  });
});

describe('useTrampaFoco', () => {
  function Panel({ activo, onCerrar }) {
    const ref = useRef(null);
    useTrampaFoco(ref, activo, onCerrar);
    return (
      <div>
        <button>fuera</button>
        <div ref={ref} tabIndex={-1}>
          <button>uno</button>
          <button>dos</button>
        </div>
      </div>
    );
  }

  it('lleva el foco adentro, lo cicla con Tab y cierra con Esc', () => {
    const cerrar = vi.fn();
    render(<Panel activo onCerrar={cerrar} />);
    const uno = screen.getByText('uno');
    const dos = screen.getByText('dos');
    expect(uno).toHaveFocus();

    dos.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(uno).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(dos).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(cerrar).toHaveBeenCalledTimes(1);
  });
});
