// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';

// GestionUsuarios solo funciona con la API real: se carga con VITE_USE_MOCKS=false
async function renderGestionUsuarios(listaUsuarios = [], areas = []) {
  vi.stubEnv('VITE_USE_MOCKS', 'false');
  vi.resetModules();
  const usuarios  = await import('../services/usuarios.js');
  const catalogos = await import('../services/catalogos.js');
  const auth      = await import('../hooks/useAuth');
  vi.spyOn(usuarios, 'getUsuarios').mockResolvedValue(listaUsuarios);
  vi.spyOn(usuarios, 'getRoles').mockResolvedValue(['SOLICITANTE', 'TECNICO', 'SUPERVISOR', 'ADMINISTRADOR']);
  vi.spyOn(catalogos, 'getAreas').mockResolvedValue(areas);
  vi.spyOn(auth, 'useAuth').mockReturnValue({ user: { id: 1, nombre: 'Admin Prueba', rol: 'ADMINISTRADOR' } });
  const { default: GestionUsuarios } = await import('../administracion/GestionUsuarios.jsx');
  // Tras resetModules, el provider debe salir del mismo módulo que usa la vista
  const { ToastProvider } = await import('../components/Toast');
  const vista = render(<ToastProvider><GestionUsuarios /></ToastProvider>);
  return { ...vista, usuarios };
}

describe('GestionUsuarios – Registrar nuevo usuario', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('evita que el navegador autollene correo y contraseña con la sesión actual', async () => {
    await renderGestionUsuarios();
    fireEvent.click(await screen.findByRole('button', { name: /Nuevo usuario/ }));

    expect(await screen.findByText('Registrar nuevo usuario')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('usuario@universidad.edu')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByLabelText(/Contraseña/)).toHaveAttribute('autocomplete', 'new-password');
  });
});

describe('GestionUsuarios – Editar usuario', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  const admin = { id: 1, nombre: 'Admin Prueba', nombres: 'Admin', apellidos: 'Prueba', correo: 'admin@u.edu', rol: 'ADMINISTRADOR', activo: true };
  const otro  = { id: 2, nombre: 'Luis Gómez', nombres: 'Luis', apellidos: 'Gómez', correo: 'luis@u.edu', rol: 'SOLICITANTE', activo: true };

  it('si el admin se edita a sí mismo, el rol queda deshabilitado con una nota informativa (sin error)', async () => {
    await renderGestionUsuarios([admin, otro]);
    const botones = await screen.findAllByRole('button', { name: /^Editar$/ });
    fireEvent.click(botones[0]);

    const select = await screen.findByLabelText('Rol del sistema');
    expect(select).toBeDisabled();
    expect(select).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('No puedes cambiar tu propio rol de administrador.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('al editar a otra persona el rol sí se puede cambiar', async () => {
    await renderGestionUsuarios([admin, otro]);
    const botones = await screen.findAllByRole('button', { name: /^Editar$/ });
    fireEvent.click(botones[1]);
    expect(await screen.findByLabelText('Rol del sistema')).toBeEnabled();
  });
});

describe('GestionUsuarios – Área responsable solo para técnicos', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  const areas   = [{ id: 3, nombre: 'Soporte TI' }];
  const tecnico = { id: 5, nombre: 'Diego Morales', nombres: 'Diego', apellidos: 'Morales', correo: 'diego@u.edu', rol: 'TECNICO', areaId: 3, activo: true };
  const solic   = { id: 6, nombre: 'Ana Ruiz', nombres: 'Ana', apellidos: 'Ruiz', correo: 'ana@u.edu', rol: 'SOLICITANTE', areaId: 3, activo: true };

  it('en la lista, los que no son técnicos muestran "—" en Área', async () => {
    await renderGestionUsuarios([tecnico, solic], areas);
    const filaTec = (await screen.findAllByRole('row')).find((tr) => tr.textContent.includes('diego@u.edu'));
    const filaSol = screen.getAllByRole('row').find((tr) => tr.textContent.includes('ana@u.edu'));
    expect(within(filaTec).getByText('Soporte TI')).toBeInTheDocument();
    expect(within(filaSol).getByText('—')).toBeInTheDocument();
    expect(within(filaSol).queryByText('Soporte TI')).not.toBeInTheDocument();
    expect(screen.queryByText('Sin área')).not.toBeInTheDocument();
  });

  it('al crear, el campo aparece solo con el rol Técnico', async () => {
    await renderGestionUsuarios([], areas);
    fireEvent.click(await screen.findByRole('button', { name: /Nuevo usuario/ }));
    const rol = await screen.findByLabelText('Rol del sistema');
    expect(screen.queryByLabelText(/Área responsable/)).not.toBeInTheDocument();

    fireEvent.change(rol, { target: { value: 'TECNICO' } });
    expect(screen.getByLabelText(/Área responsable/)).toBeInTheDocument();

    fireEvent.change(rol, { target: { value: 'SUPERVISOR' } });
    expect(screen.queryByLabelText(/Área responsable/)).not.toBeInTheDocument();
  });

  it('al editar un técnico y pasarlo a otro rol, oculta el campo y envía areaId null', async () => {
    const { usuarios } = await renderGestionUsuarios([tecnico], areas);
    const actualizar = vi.spyOn(usuarios, 'actualizarUsuario').mockResolvedValue({});
    vi.spyOn(usuarios, 'cambiarRol').mockResolvedValue({});

    // Tabla y tarjeta móvil tienen cada una su botón "Editar"
    fireEvent.click((await screen.findAllByRole('button', { name: /^Editar$/ }))[0]);
    expect(await screen.findByLabelText(/Área responsable/)).toHaveValue('3');

    fireEvent.change(screen.getByLabelText('Rol del sistema'), { target: { value: 'SUPERVISOR' } });
    expect(screen.queryByLabelText(/Área responsable/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar cambio de rol' }));

    await waitFor(() => expect(actualizar).toHaveBeenCalledWith(5, expect.objectContaining({ areaId: null })));
    // La confirmación sale como toast de éxito
    expect(await screen.findByRole('status')).toHaveTextContent('Usuario actualizado exitosamente.');
  });
});
