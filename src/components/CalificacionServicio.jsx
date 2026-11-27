/**
 * CalificacionServicio.jsx — Calificación del servicio (1–5 + comentario opcional).
 *
 * - Solo aplica a solicitudes RESUELTA o CERRADA; en otro estado no renderiza nada.
 * - Si la funcionalidad no está disponible, no renderiza nada. En modo API sin endpoint
 *   de backend funciona como vista previa local (ver services/calificaciones.js).
 * - `puedeCalificar`: el solicitante dueño de la solicitud ve el formulario si aún no calificó.
 *   El resto (supervisor, administrador) ve la calificación en solo lectura.
 * - Una sola calificación por solicitud, sin edición.
 * - CERRADA: se califica hasta 168 h calendario después de `cerradaEn`; pasado ese plazo,
 *   sin calificación, se muestra "El plazo para calificar terminó" sin formulario.
 * - `ahora` (opcional) fija la hora de referencia; útil en pruebas.
 */
import { useState, useEffect, useCallback } from 'react';
import Button from './Button';
import Icon from './Icon';
import { SkeletonFilas } from './Skeleton';
import ErrorState from './ErrorState';
import { CALIFICACION } from '../config/constants';
import {
  calificacionDisponible,
  esVistaPreviaLocal,
  esCalificable,
  plazoCalificacionVigente,
  MENSAJE_PLAZO_CALIFICAR_TERMINADO,
  getCalificacion,
  calificarSolicitud,
  validarCalificacion,
} from '../services/calificaciones.js';
import { formatFechaVisual } from '../services/mappers.js';

const PUNTAJES = Array.from(
  { length: CALIFICACION.puntajeMax - CALIFICACION.puntajeMin + 1 },
  (_, i) => CALIFICACION.puntajeMin + i,
);

export function Estrellas({ puntaje }) {
  return (
    <span className="calificacion-estrellas-lectura" role="img" aria-label={`${puntaje} de ${CALIFICACION.puntajeMax}`}>
      {PUNTAJES.map((n) => (
        <span key={n} aria-hidden="true" className={n <= puntaje ? 'activa' : ''}>★</span>
      ))}
    </span>
  );
}

export default function CalificacionServicio({ solicitud, puedeCalificar = false, ahora }) {
  const visible = Boolean(solicitud) && calificacionDisponible() && esCalificable(solicitud);
  const plazoVigente = visible && plazoCalificacionVigente(solicitud, ahora ?? new Date());

  const [calificacion, setCalificacion] = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [puntaje,      setPuntaje]      = useState(0);
  const [comentario,   setComentario]   = useState('');
  const [enviando,     setEnviando]     = useState(false);
  const [errEnvio,     setErrEnvio]     = useState('');
  const [recienEnviada, setRecienEnviada] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setCalificacion(await getCalificacion(solicitud));
    } catch {
      setError('No pudimos cargar la calificación. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [solicitud]);

  useEffect(() => {
    if (visible) cargar();
  }, [visible, cargar]);

  if (!visible) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const datos = { puntaje, comentario: comentario.trim() };
    const msg = validarCalificacion(datos);
    if (msg) { setErrEnvio(msg); return; }

    setEnviando(true);
    setErrEnvio('');
    try {
      const nueva = await calificarSolicitud(solicitud, datos);
      setCalificacion(nueva);
      setRecienEnviada(true);
    } catch (err) {
      setErrEnvio(err?.message || 'No se pudo registrar la calificación.');
    } finally {
      setEnviando(false);
    }
  };

  let contenido;
  if (loading) {
    contenido = <SkeletonFilas filas={2} columnas={2} />;
  } else if (error) {
    contenido = <ErrorState message={error} onRetry={cargar} compact />;
  } else if (calificacion) {
    contenido = (
      <div className="calificacion-lectura">
        {recienEnviada && (
          <div className="message success" role="status">
            <Icon name="check" /><div><strong>¡Gracias por calificar el servicio!</strong></div>
          </div>
        )}
        <Estrellas puntaje={calificacion.puntaje} />
        {calificacion.comentario && <p className="calificacion-comentario">“{calificacion.comentario}”</p>}
        {calificacion.creadoEn && (
          <small className="muted-note">Calificada el {formatFechaVisual(calificacion.creadoEn)}</small>
        )}
      </div>
    );
  } else if (!plazoVigente) {
    contenido = <p className="muted-note">{MENSAJE_PLAZO_CALIFICAR_TERMINADO}</p>;
  } else if (!puedeCalificar) {
    contenido = <p className="muted-note">El solicitante aún no ha calificado este servicio.</p>;
  } else {
    contenido = (
      <form className="calificacion-form" onSubmit={handleSubmit} noValidate>
        <fieldset className="calificacion-estrellas">
          <legend>¿Cómo calificarías la atención recibida?</legend>
          <div className="calificacion-opciones">
            {PUNTAJES.map((n) => (
              <label key={n} className={n <= puntaje ? 'activa' : ''}>
                <input
                  type="radio"
                  name="calificacion-puntaje"
                  className="sr-only"
                  value={n}
                  checked={puntaje === n}
                  onChange={() => { setPuntaje(n); setErrEnvio(''); }}
                  aria-label={`${n} de ${CALIFICACION.puntajeMax}`}
                />
                <span aria-hidden="true">★</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label className="field-label" htmlFor="calificacion-comentario">Comentario (opcional)</label>
          <textarea
            id="calificacion-comentario"
            value={comentario}
            maxLength={CALIFICACION.maxComentario}
            onChange={(e) => setComentario(e.target.value)}
            placeholder="Cuéntanos cómo fue la atención"
          />
          <small className="muted-note calificacion-contador">
            {comentario.length}/{CALIFICACION.maxComentario}
          </small>
        </div>

        {errEnvio && (
          <div className="message error" role="alert">
            <Icon name="alert" /><div><strong>{errEnvio}</strong></div>
          </div>
        )}

        <Button type="submit" full disabled={enviando || !puntaje}>
          {enviando ? 'Enviando…' : 'Enviar calificación'}
        </Button>
      </form>
    );
  }

  return (
    <section className="panel status-panel calificacion-panel" aria-labelledby="calificacion-titulo">
      <h2 id="calificacion-titulo" className="card-label">Calificación del servicio</h2>
      {esVistaPreviaLocal() && (
        <p className="muted-note">Vista previa: la calificación se guarda solo en este navegador.</p>
      )}
      {contenido}
    </section>
  );
}
