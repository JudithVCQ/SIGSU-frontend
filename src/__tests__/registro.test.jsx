// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import * as authHook from '../hooks/useAuth';
import * as authService from '../services/auth.js';
import * as solicitudesMock from '../mocks/solicitudes.js';
import { resetUsuariosMock } from '../mocks/usuarios.js';
import { mapUsuario, mapSolicitud } from '../services/mappers.js';
import { validarRegistro } from '../auth/validarRegistro.js';
import RegistroPage from '../auth/RegistroPage';
import LoginPage from '../auth/LoginPage';
import DetalleSolicitud from '../solicitudes/DetalleSolicitud';
import { ToastProvider } from '../components/Toast';

const sinSesion = { user: null, loading: false, login: vi.fn() };

function renderRegistro(auth = sinSesion) {
  vi.spyOn(authHook, 'useAuth').mockReturnValue(auth);
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/registro']}>
        <Routes>
          <Route path="/registro" element={<RegistroPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/supervisor" element={<p>Panel del supervisor</p>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

// El error en línea forma parte del nombre accesible: se busca por el inicio de la etiqueta
const campo = (etiqueta) => screen.getByLabelText(new RegExp(`^${etiqueta}`));

function llenar(cambios = {}) {
  const valores = {
    'Nombres': 'María',
    'Apellidos': 'Quispe',
    'Correo': 'maria.quispe@universidad.edu',
    'Vínculo con la universidad': 'DOCENTE',
    'Contraseña': 'secreta123',
    'Confirmar contraseña': 'secreta123',
    ...cambios,
  };
  for (const [etiqueta, value] of Object.entries(valores)) {
    fireEvent.change(campo(etiqueta), { target: { value } });
  }
}

const enviar = () => fireEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));

beforeEach(() => resetUsuariosMock());
afterEach(() => vi.restoreAllMocks());

describe('validarRegistro', () => {
  const ok = {
    nombres: 'A', apellidos: 'B', correo: 'a@b.pe', vinculo: 'ESTUDIANTE',
    contrasena: '12345678', confirmacion: '12345678',
  };

  it('acepta datos completos y los límites 8 y 72 de la contraseña', () => {
    expect(validarRegistro(ok)).toEqual({});
    const larga = 'x'.repeat(72);
    expect(validarRegistro({ ...ok, contrasena: larga, confirmacion: larga })).toEqual({});
  });

  it('rechaza contraseñas fuera de rango, correo mal formado y confirmación distinta', () => {
    expect(validarRegistro({ ...ok, contrasena: '1234567', confirmacion: '1234567' }).contrasena).toContain('8');
    const larga = 'x'.repeat(73);
    expect(validarRegistro({ ...ok, contrasena: larga, confirmacion: larga }).contrasena).toContain('72');
    expect(validarRegistro({ ...ok, correo: 'sin-arroba' }).correo).toBeTruthy();
    expect(validarRegistro({ ...ok, confirmacion: 'otra-cosa' }).confirmacion).toBe('Las contraseñas no coinciden');
  });
});

describe('RegistroPage', () => {
  it('muestra los errores junto a cada campo y no envía', () => {
    const spy = vi.spyOn(authService, 'registrarse');
    renderRegistro();
    enviar();
    for (const texto of [
      'Ingresa tus nombres', 'Ingresa tus apellidos', 'Ingresa tu correo',
      'Selecciona tu vínculo con la universidad', 'Ingresa una contraseña', 'Confirma tu contraseña',
    ]) {
      expect(screen.getByText(texto)).toBeInTheDocument();
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('usa autocomplete correcto, ofrece los tres vínculos y deja ver la contraseña', () => {
    renderRegistro();
    expect(campo('Nombres')).toHaveAttribute('autocomplete', 'given-name');
    expect(campo('Apellidos')).toHaveAttribute('autocomplete', 'family-name');
    expect(campo('Correo')).toHaveAttribute('autocomplete', 'email');
    expect(campo('Contraseña')).toHaveAttribute('autocomplete', 'new-password');
    expect(campo('Confirmar contraseña')).toHaveAttribute('autocomplete', 'new-password');
    const opciones = within(campo('Vínculo con la universidad')).getAllByRole('option');
    expect(opciones.map((o) => o.textContent).slice(1)).toEqual(['Estudiante', 'Docente', 'Personal administrativo']);

    fireEvent.click(screen.getAllByRole('button', { name: 'Mostrar contraseña' })[0]);
    expect(campo('Contraseña')).toHaveAttribute('type', 'text');
  });

  it('al registrarse vuelve al login con aviso y el correo ya escrito', async () => {
    const spy = vi.spyOn(authService, 'registrarse');
    renderRegistro();
    llenar({ 'Correo': '  Maria.Quispe@universidad.edu ' });
    enviar();

    expect(await screen.findByRole('heading', { level: 1, name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(spy).toHaveBeenCalledWith({
      nombres: 'María', apellidos: 'Quispe', correo: 'maria.quispe@universidad.edu',
      contrasena: 'secreta123', vinculo: 'DOCENTE',
    });
    expect(screen.getByRole('status')).toHaveTextContent('Cuenta creada. Inicia sesión con tu correo');
    expect(screen.getByLabelText('Correo institucional')).toHaveValue('maria.quispe@universidad.edu');
  });

  it('muestra el correo repetido junto al campo correo', async () => {
    renderRegistro();
    llenar({ 'Correo': 'camila.rojas@universidad.edu' });
    enviar();
    expect(await screen.findByText('Ya existe una cuenta con este correo.')).toBeInTheDocument();
    expect(campo('Correo')).toHaveAttribute('aria-invalid', 'true');
  });

  it('trata como correo repetido un 400 con ese mensaje', async () => {
    vi.spyOn(authService, 'registrarse').mockRejectedValue(
      Object.assign(new Error('El correo ya se encuentra registrado'), { status: 400 }),
    );
    renderRegistro();
    llenar();
    enviar();
    expect(await screen.findByText('Ya existe una cuenta con este correo.')).toBeInTheDocument();
  });

  it('otros errores salen en un toast con el mensaje del backend', async () => {
    vi.spyOn(authService, 'registrarse').mockRejectedValue(
      Object.assign(new Error('El vínculo no es válido'), { status: 400 }),
    );
    renderRegistro();
    llenar();
    enviar();
    expect(await screen.findByRole('alert')).toHaveTextContent('El vínculo no es válido');
    expect(screen.queryByText('Ya existe una cuenta con este correo.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeEnabled();
  });

  it('con sesión activa redirige al panel del rol', () => {
    renderRegistro({ user: { id: 3, rol: 'SUPERVISOR' }, loading: false });
    expect(screen.getByText('Panel del supervisor')).toBeInTheDocument();
  });
});

describe('vínculo del solicitante', () => {
  it('los mappers lo traducen en el usuario y en la solicitud', () => {
    expect(mapUsuario({ id: 1, vinculo: 'ADMINISTRATIVO' }).vinculo).toBe('Personal administrativo');
    expect(mapUsuario({ id: 1 }).vinculo).toBe('');
    expect(mapSolicitud({ id: 1, vinculoSolicitante: 'ESTUDIANTE' }).vinculoSolicitante).toBe('Estudiante');
    expect(mapSolicitud({ id: 1 }).vinculoSolicitante).toBe('');
  });

  it('se ve junto al nombre en los Datos del detalle y en las otras solicitudes', async () => {
    vi.spyOn(authHook, 'useAuth').mockReturnValue({ user: { id: 9, rol: 'SUPERVISOR' } });
    vi.spyOn(solicitudesMock, 'getSolicitudByCodigo').mockReturnValue(
      solicitudesMock.INITIAL_SOLICITUDES.find((s) => s.codigo === 'SIG-00131'),
    );
    render(
      <MemoryRouter initialEntries={['/solicitudes/SIG-00131']}>
        <Routes><Route path="/solicitudes/:id" element={<DetalleSolicitud />} /></Routes>
      </MemoryRouter>,
    );
    const datos = screen.getByRole('heading', { name: 'Datos' }).closest('section');
    expect(within(datos).getByText('Camila Rojas (Estudiante)')).toBeInTheDocument();
    const otras = (await screen.findByText('Otras solicitudes de este solicitante')).closest('section');
    expect(within(otras).getByText('Camila Rojas (Estudiante)')).toBeInTheDocument();
  });
});
