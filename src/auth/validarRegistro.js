/** Validación del formulario de registro (límites de RegistroPublicoRequest). */
const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** @returns {Record<string, string>} solo los campos con error. */
export function validarRegistro({ nombres, apellidos, correo, vinculo, contrasena, confirmacion }) {
  const errores = {};

  if (!nombres.trim()) errores.nombres = 'Ingresa tus nombres';
  else if (nombres.trim().length > 100) errores.nombres = 'Máximo 100 caracteres';

  if (!apellidos.trim()) errores.apellidos = 'Ingresa tus apellidos';
  else if (apellidos.trim().length > 100) errores.apellidos = 'Máximo 100 caracteres';

  if (!correo.trim()) errores.correo = 'Ingresa tu correo';
  else if (!FORMATO_CORREO.test(correo.trim())) errores.correo = 'Formato de correo no válido';
  else if (correo.trim().length > 250) errores.correo = 'Máximo 250 caracteres';

  if (!vinculo) errores.vinculo = 'Selecciona tu vínculo con la universidad';

  if (!contrasena) errores.contrasena = 'Ingresa una contraseña';
  else if (contrasena.length < 8) errores.contrasena = 'La contraseña debe tener al menos 8 caracteres';
  else if (contrasena.length > 72) errores.contrasena = 'La contraseña no puede exceder 72 caracteres';

  if (!confirmacion) errores.confirmacion = 'Confirma tu contraseña';
  else if (confirmacion !== contrasena) errores.confirmacion = 'Las contraseñas no coinciden';

  return errores;
}
