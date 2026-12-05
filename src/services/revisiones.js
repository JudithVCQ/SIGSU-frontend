/** src/services/revisiones.js — Revisiones por calificación baja (RN-018, RN-019). */
import { apiGet, apiPut } from './apiClient.js';
import { mapRevision } from './mappers.js';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
const cargarMock = () => import('../mocks/revisiones.js');

export const MAX_CAUSA = 250;

/** Se emite al cerrar una revisión para que el contador del menú se actualice. */
export const EVENTO_REVISIONES = 'sigsu:revisiones';

/** GET /api/revisiones: revisiones abiertas. */
export async function listar() {
  const datos = USE_MOCKS
    ? (await cargarMock()).listarRevisionesMock()
    : await apiGet('/api/revisiones');
  return (Array.isArray(datos) ? datos : []).map(mapRevision).filter((r) => !r.cerradaEn);
}

/** Mensaje de validación del cierre por campo; objeto vacío si todo está bien. */
export function validarCierre({ causa = '', accion = '' } = {}) {
  const errores = {};
  if (!causa.trim()) errores.causa = 'Describe la causa.';
  else if (causa.trim().length > MAX_CAUSA) errores.causa = `La causa admite hasta ${MAX_CAUSA} caracteres.`;
  if (!accion.trim()) errores.accion = 'Describe la acción correctiva.';
  return errores;
}

/** PUT /api/revisiones/{id} (CerrarRevisionRequest). */
export async function cerrar(id, { causa = '', accion = '' } = {}) {
  const invalido = Object.values(validarCierre({ causa, accion }))[0];
  if (invalido) throw new Error(invalido);
  const body = { causa: causa.trim(), accion: accion.trim() };
  const respuesta = USE_MOCKS
    ? (await cargarMock()).cerrarRevisionMock(id, body)
    : await apiPut(`/api/revisiones/${id}`, body);
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_REVISIONES));
  return mapRevision(respuesta);
}
