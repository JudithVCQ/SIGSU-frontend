/** "Camila Rojas (Estudiante)"; sin vínculo, solo el nombre. */
export function nombreConVinculo(nombre, vinculo) {
  if (!nombre) return '';
  return vinculo ? `${nombre} (${vinculo})` : nombre;
}
