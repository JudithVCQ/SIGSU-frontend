// TEMPORAL: política de plazos simulada (modo mocks). Mismo formato que PoliticaResponse.
import { PLAZOS_POR_ESTADO } from '../config/plazos';
import { CATEGORIAS } from '../config/constants';

const PRIORIDADES = { 1: ['ALTA', 'Alta'], 2: ['MEDIA', 'Media'], 3: ['BAJA', 'Baja'] };

/** Categorías con id, como las devuelve GET /api/categorias (ya mapeadas). */
export const CATEGORIAS_POLITICA_MOCK = CATEGORIAS.map((nombre, i) => ({ id: i + 1, codigo: '', nombre, activo: true }));

const nombreCategoria = (id) => CATEGORIAS_POLITICA_MOCK.find((c) => c.id === Number(id))?.nombre ?? null;

const semilla = () => ({
  id: 1,
  version: 1,
  vigenteDesde: '2026-11-01T05:00:00',
  inicioManana: '08:00:00',
  finManana: '12:00:00',
  inicioTarde: '13:00:00',
  finTarde: '17:00:00',
  administradorId: 1,
  administradorNombre: 'Carlos Ramos',
  creadoEn: '2026-11-01T05:00:00',
  plazos: Object.entries(PRIORIDADES).flatMap(([id, [codigo, nombre]]) =>
    Object.entries(PLAZOS_POR_ESTADO[codigo]).map(([estado, horasHabiles]) => ({
      prioridadId: Number(id),
      prioridadNombre: nombre,
      categoriaId: null,
      categoriaNombre: null,
      estado,
      horasHabiles,
    }))),
});

let vigente = semilla();

export function getPoliticaMock() {
  return vigente;
}

export function crearPoliticaMock({ plazos, ...horario }) {
  vigente = {
    ...vigente,
    ...horario,
    id: vigente.id + 1,
    version: vigente.version + 1,
    vigenteDesde: new Date().toISOString(),
    plazos: plazos.map((p) => ({
      categoriaId: null,
      ...p,
      categoriaNombre: p.categoriaId != null ? nombreCategoria(p.categoriaId) : null,
      prioridadNombre: PRIORIDADES[p.prioridadId]?.[1] ?? '',
    })),
  };
  return vigente;
}

/** Solo para pruebas. */
export function resetPoliticaMock() {
  vigente = semilla();
}
