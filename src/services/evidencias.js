/**
 * src/services/evidencias.js — Utilidades para mostrar evidencias (sin llamadas HTTP).
 *
 * El backend devuelve en EvidenciaResponse.archivoUrl una URL pública de Cloudinary
 * (ej. https://res.cloudinary.com/<cloud>/image/upload/v123/solicitud_11_xxx.jpg).
 * Cloudinary permite transformar el archivo agregando parámetros después de "/upload/":
 *  - Miniatura liviana: "c_fill,w_400,h_300/"
 *  - Forzar descarga:   "fl_attachment/"
 * Los recursos "raw" (/raw/upload/) no admiten transformaciones: se usa la URL original.
 */

const MINIATURA = 'c_fill,w_400,h_300';
const DESCARGA  = 'fl_attachment';

/** true si la URL es de Cloudinary y admite transformaciones (image/video upload). */
export function esUrlCloudinary(url) {
  if (typeof url !== 'string' || !url) return false;
  try {
    const { hostname, pathname } = new URL(url);
    const esHost = hostname === 'res.cloudinary.com' || hostname.endsWith('.cloudinary.com');
    return esHost && /\/(image|video)\/upload\//.test(pathname);
  } catch {
    return false;
  }
}

function insertarTransformacion(url, transformacion) {
  if (!esUrlCloudinary(url)) return url;
  if (url.includes(`/upload/${transformacion}/`)) return url;
  return url.replace('/upload/', `/upload/${transformacion}/`);
}

/** URL de miniatura liviana (Cloudinary) o la URL original. */
export function urlMiniatura(url) {
  return insertarTransformacion(url, MINIATURA) ?? null;
}

/** URL que fuerza la descarga (Cloudinary) o la URL original. */
export function urlDescarga(url) {
  return insertarTransformacion(url, DESCARGA) ?? null;
}

/**
 * Tipo de evidencia para decidir cómo mostrarla: 'imagen' | 'pdf' | 'otro'.
 * Usa tipoMime; si no viene (mocks), infiere por la extensión del nombre.
 */
export function tipoEvidencia(evidencia) {
  const mime = (evidencia?.tipoMime ?? '').toLowerCase();
  if (mime.startsWith('image/')) return 'imagen';
  if (mime === 'application/pdf') return 'pdf';
  if (mime) return 'otro';

  const nombre = (evidencia?.nombreArchivo ?? evidencia?.nombre ?? evidencia?.name ?? '').toLowerCase();
  if (/\.(jpe?g|png|gif|webp)$/.test(nombre)) return 'imagen';
  if (nombre.endsWith('.pdf')) return 'pdf';
  return 'otro';
}

// ---------------------------------------------------------------------------
// Antes de subir: archivo repetido (el backend no tiene DELETE de evidencias)
// ---------------------------------------------------------------------------

/** Tamaños con los que puede figurar un archivo ya adjunto (bytes o texto). */
function tamanosTexto(bytes) {
  const mb = `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  const kb = bytes / 1024;
  const corto = kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : mb;
  return [corto, mb];
}

/**
 * true si `archivo` (File) tiene el mismo nombre y tamaño que una evidencia ya adjunta.
 * El tamaño se compara en bytes (EvidenciaResponse.tamanoBytes) o, si solo hay texto
 * (mocks), con el texto que se mostraría para ese tamaño.
 */
export function esEvidenciaRepetida(archivo, evidencias = []) {
  if (!archivo?.name) return false;
  return evidencias.some((e) => {
    const nombre = e?.nombreArchivo ?? e?.nombre ?? e?.name;
    if (nombre !== archivo.name) return false;
    if (typeof e?.tamanoBytes === 'number') return e.tamanoBytes === archivo.size;
    const tamano = e?.tamano ?? e?.size;
    if (typeof tamano === 'number') return tamano === archivo.size;
    return typeof tamano === 'string' && tamanosTexto(archivo.size).includes(tamano.trim());
  });
}

// ---------------------------------------------------------------------------
// Quién subió la evidencia
// ---------------------------------------------------------------------------

const normalizarNombre = (t) => String(t ?? '').trim().toLowerCase();

/**
 * Rol de quien subió la evidencia respecto de la solicitud: 'Solicitante' | 'Técnico' | ''.
 * Compara autorId con solicitanteId / responsableId; si no hay ids (mocks), por nombre.
 * Si el autor no es ninguno de los dos (ej. un técnico anterior), devuelve ''.
 */
export function origenEvidencia(evidencia, solicitud) {
  if (!evidencia || !solicitud) return '';
  const autorId = evidencia.autorId ?? evidencia.cargadoPorId ?? null;
  if (autorId != null) {
    if (solicitud.solicitanteId != null && String(autorId) === String(solicitud.solicitanteId)) return 'Solicitante';
    if (solicitud.responsableId != null && String(autorId) === String(solicitud.responsableId)) return 'Técnico';
  }
  const autor = normalizarNombre(evidencia.autorNombre ?? evidencia.cargadoPor);
  if (!autor) return '';
  if (autor === normalizarNombre(solicitud.solicitante)) return 'Solicitante';
  if (autor === normalizarNombre(solicitud.responsable)) return 'Técnico';
  return '';
}
