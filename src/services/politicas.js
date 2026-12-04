/** src/services/politicas.js — Política de plazos (RF-042), solo administrador. */
import { apiGet, apiPost } from './apiClient.js';
import { mapPolitica } from './mappers.js';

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

/** POST /api/politicas (PoliticaRequest): crea una versión nueva. */
export async function crear(body) {
  if (USE_MOCKS) return mapPolitica((await cargarMock()).crearPoliticaMock(body));
  return mapPolitica(await apiPost('/api/politicas', body));
}
