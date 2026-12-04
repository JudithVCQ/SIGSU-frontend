export const VINCULO_SIN_ESPECIFICAR = 'Sin especificar';

/** "Camila Rojas (Estudiante)"; si el vínculo no llega, "Camila Rojas (Sin especificar)". */
export function nombreConVinculo(nombre, vinculo) {
  if (!nombre) return '';
  return `${nombre} (${vinculo || VINCULO_SIN_ESPECIFICAR})`;
}
