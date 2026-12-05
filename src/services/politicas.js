/** src/services/politicas.js — Política de plazos (RF-042), solo administrador. */
import { apiGet, apiPost } from './apiClient.js';
import { mapPolitica } from './mappers.js';
import { getCategorias } from './catalogos.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
const cargarMock = () => import('../mocks/politicas.js');

/** GET /api/politicas: versión vigente, o null si aún no hay ninguna. */
export async function consultar() {
  if (USE_MOCKS) return mapPolitica((await cargarMock()).getPoliticaMock());
  try {
    return mapPolitica(await apiGet('/api/politicas'));
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

/**
 * POST /api/politicas (PoliticaRequest): crea una versión nueva.
 * Cada plazo lleva prioridadId, estado y horasHabiles; los específicos de una
 * categoría llevan además su categoriaId.
 */
export async function crear(body) {
  if (USE_MOCKS) return mapPolitica((await cargarMock()).crearPoliticaMock(body));
  return mapPolitica(await apiPost('/api/politicas', body));
}

/** Categorías activas para una política específica (GET /api/categorias). */
export async function categoriasDisponibles() {
  const lista = USE_MOCKS ? (await cargarMock()).CATEGORIAS_POLITICA_MOCK : await getCategorias();
  return lista.filter((c) => c.activo !== false);
}
