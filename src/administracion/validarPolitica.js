/** Validación del formulario de la política de plazos. Funciones puras. */
export const CAMPOS_HORARIO = ['inicioManana', 'finManana', 'inicioTarde', 'finTarde'];

export function validarPolitica({ horario, horas }) {
  const errores = { horario: '', horas: {} };
  const { inicioManana, finManana, inicioTarde, finTarde } = horario;

  // "HH:MM" se puede comparar como texto
  if (CAMPOS_HORARIO.some((c) => !horario[c])) errores.horario = 'Completa las cuatro horas.';
  else if (inicioManana >= finManana) errores.horario = 'En la mañana, el inicio debe ser anterior al fin.';
  else if (inicioTarde >= finTarde) errores.horario = 'En la tarde, el inicio debe ser anterior al fin.';
  else if (finManana >= inicioTarde) errores.horario = 'La mañana debe terminar antes de que empiece la tarde.';

  Object.entries(horas).forEach(([clave, valor]) => {
    const n = Number(valor);
    if (String(valor).trim() === '' || !Number.isInteger(n) || n < 1) {
      errores.horas[clave] = 'Entero de 1 o más.';
    }
  });
  return errores;
}

export const esValida = (errores) => !errores.horario && Object.keys(errores.horas).length === 0;
