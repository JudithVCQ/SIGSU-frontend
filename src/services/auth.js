/** src/services/auth.js — Operaciones de autenticación */
import { apiGet, apiPost } from './apiClient.js';
import { mapUsuario } from './mappers.js';
import { registrarUsuarioMock } from '../mocks/usuarios.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

/**
 * POST /api/auth/registro (RegistroPublicoRequest): alta pública de un solicitante.
 * `vinculo` es ESTUDIANTE, DOCENTE o ADMINISTRATIVO. Responde UsuarioResponse, sin token.
 */
export async function registrarse({ nombres, apellidos, correo, contrasena, vinculo }) {
  const body = { nombres, apellidos, correo, contrasena, vinculo };
  if (USE_MOCKS) return mapUsuario(registrarUsuarioMock(body));
  return mapUsuario(await apiPost('/api/auth/registro', body));
}

/** POST /api/auth/login — devuelve { token, tipo, expiraEn, usuario } mapeado */
export async function loginApi(correo, contrasena) {
  const data = await apiPost('/api/auth/login', { correo, contrasena });
  return {
    token:    data.token,
    tipo:     data.tipo,
    expiraEn: data.expiraEn,
    usuario:  mapUsuario(data.usuario),
  };
}

/** GET /api/auth/perfil — devuelve el usuario autenticado (mapeado) */
export async function getPerfilApi() {
  const data = await apiGet('/api/auth/perfil');
  return mapUsuario(data);
}

/** POST /api/auth/logout — cierra sesión en el servidor */
export async function logoutApi() {
  try {
    await apiPost('/api/auth/logout', {});
  } catch {
    // Si el logout falla (ej. token ya expirado) lo ignoramos:
    // la limpieza local siempre se ejecuta en AuthContext.
  }
}

