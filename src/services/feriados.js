/** src/services/feriados.js — Calendario de feriados (RF-042), solo administrador. */
import { apiGet, apiPost, apiDelete } from './apiClient.js';
import { mapCalendario } from './mappers.js';
import { setFeriadosCargados } from '../config/calendario.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
const cargarMock = () => import('../mocks/feriados.js');

export const MAX_NOMBRE_FERIADO = 150;

// El cálculo de respaldo de horas hábiles usa los feriados ya cargados
function recordar(calendario) {
  setFeriadosCargados(calendario.feriados.map((f) => f.fecha));
  return calendario;
}

/** GET /api/feriados: versión vigente (lista vacía si aún no hay ninguna). */
export async function consultar() {
  if (USE_MOCKS) return recordar(mapCalendario((await cargarMock()).getCalendarioMock()));
  try {
    return recordar(mapCalendario(await apiGet('/api/feriados')));
  } catch (err) {
    if (err.status === 404) return mapCalendario(null);
    throw err;
  }
}

/** POST /api/feriados (FeriadoVersionRequest): versión nueva con la lista completa. */
export async function crear({ feriados }) {
  const body = { feriados: feriados.map(({ fecha, nombre }) => ({ fecha, nombre })) };
  const datos = USE_MOCKS
    ? (await cargarMock()).crearCalendarioMock(body)
    : await apiPost('/api/feriados', body);
  return recordar(mapCalendario(datos));
}

/** DELETE /api/feriados/{fecha}, con la fecha 'AAAA-MM-DD'. */
export async function eliminar(fecha) {
  const datos = USE_MOCKS
    ? (await cargarMock()).eliminarFeriadoMock(fecha)
    : await apiDelete(`/api/feriados/${encodeURIComponent(fecha)}`);
  return recordar(mapCalendario(datos));
}
