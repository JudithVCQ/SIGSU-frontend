// TEMPORAL: usuarios simulados (modo mocks). Mismo formato que UsuarioResponse.
const USUARIOS_BASE = [
  { id: 101, nombres: 'Camila', apellidos: 'Rojas',   correo: 'camila.rojas@universidad.edu',  vinculo: 'ESTUDIANTE' },
  { id: 102, nombres: 'Luis',   apellidos: 'Torres',  correo: 'luis.torres@universidad.edu',   vinculo: 'DOCENTE' },
  { id: 103, nombres: 'Pedro',  apellidos: 'Sánchez', correo: 'pedro.sanchez@universidad.edu', vinculo: 'ADMINISTRATIVO' },
  { id: 104, nombres: 'Ana',    apellidos: 'Mendoza', correo: 'ana.mendoza@universidad.edu',   vinculo: 'ESTUDIANTE' },
  { id: 105, nombres: 'Elena',  apellidos: 'Torres',  correo: 'elena.torres@universidad.edu',  vinculo: 'DOCENTE' },
  { id: 106, nombres: 'Jorge',  apellidos: 'Vargas',  correo: 'jorge.vargas@universidad.edu',  vinculo: 'ADMINISTRATIVO' },
  { id: 107, nombres: 'Carlos', apellidos: 'Gómez',   correo: 'carlos.gomez@universidad.edu',  vinculo: 'ESTUDIANTE' },
].map((u) => ({ rol: 'SOLICITANTE', activo: true, areaId: null, ...u }));

// Vínculo ya traducido, como lo deja el mapper en la solicitud (vinculoSolicitante)
const TEXTO_VINCULO = { ESTUDIANTE: 'Estudiante', DOCENTE: 'Docente', ADMINISTRATIVO: 'Administrativo' };

let usuarios = [...USUARIOS_BASE];

export function vinculoDeUsuarioMock(id) {
  const u = USUARIOS_BASE.find((x) => x.id === id);
  return u ? TEXTO_VINCULO[u.vinculo] : '';
}

/** Alta pública: rechaza un correo repetido como lo haría el backend (409). */
export function registrarUsuarioMock({ nombres, apellidos, correo, vinculo }) {
  const normalizado = correo.trim().toLowerCase();
  if (usuarios.some((u) => u.correo === normalizado)) {
    throw Object.assign(new Error('El correo ya está registrado.'), { status: 409 });
  }
  const nuevo = {
    id: Math.max(...usuarios.map((u) => u.id)) + 1,
    nombres,
    apellidos,
    correo: normalizado,
    rol: 'SOLICITANTE',
    vinculo,
    areaId: null,
    activo: true,
  };
  usuarios = [...usuarios, nuevo];
  return nuevo;
}

/** Solo para pruebas. */
export function resetUsuariosMock() {
  usuarios = [...USUARIOS_BASE];
}
