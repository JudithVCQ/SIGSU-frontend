/**
 * CalificacionServicio.jsx — Calificación del servicio (1–5 + comentario opcional).
 *
 * - Solo aplica a solicitudes RESUELTA o CERRADA (no duplicadas); en otro estado no renderiza nada,
 *   salvo una reabierta en EN_ATENCION que ya tenía nota: se ve en solo lectura.
 * - `puedeCalificar`: el solicitante dueño registra y edita su nota. Cada edición crea una versión.
 *   El resto (supervisor, administrador) la ve en solo lectura.
 * - CERRADA: hasta 168 h calendario después de `cerradaEn`; luego queda en solo lectura con
 *   "El plazo para calificar terminó". Una reapertura pendiente también la bloquea.
 * - `ahora` (opcional) fija la hora de referencia; útil en pruebas.
 */
import { useState, useEffect, useCallback } from 'react';
import Button from './Button';
import { SkeletonFilas } from './Skeleton';
import ErrorState from './ErrorState';
import Icon from './Icon';
import { useToast } from './Toast';
import { CALIFICACION } from '../config/constants';
import {
  esCalificable,
  plazoCalificacionVigente,
  MENSAJE_PLAZO_CALIFICAR_TERMINADO,
  consultar,
  registrar,
  editar,
  validarCalificacion,
} from '../services/calificaciones.js';
import { formatFechaVisual } from '../services/mappers.js';
import { estadoApiDe } from '../routes/vistasRapidas';
import { mensajeBackend } from '../solicitudes/mensajeBackend';

const PUNTAJES = Array.from(
  { length: CALIFICACION.puntajeMax - CALIFICACION.puntajeMin + 1 },
  (_, i) => CALIFICACION.puntajeMin + i,
);

const MENSAJE_REAPERTURA = 'La calificación queda en pausa mientras se revisa la reapertura.';
const MENSAJE_REABIERTA = 'La calificación se podrá editar cuando el caso vuelva a resolverse';

/** Estrellas de solo lectura seguidas de la etiqueta de la escala. */
export function Estrellas({ puntaje }) {
  return (
    <span className="calificacion-valor">
      <span className="calificacion-estrellas-lectura" role="img" aria-label={`${puntaje} de ${CALIFICACION.puntajeMax}`}>
        {PUNTAJES.map((n) => (
          <span key={n} aria-hidden="true" className={n <= puntaje ? 'activa' : ''}>★</span>
        ))}
      </span>
      <span className="calificacion-etiqueta">{CALIFICACION.etiquetas[puntaje]}</span>
    </span>
  );
}

/** Versiones anteriores y vigente, de la más reciente a la más antigua. */
function HistorialCalificacion({ versiones }) {
  const ordenadas = [...versiones].sort((a, b) => String(b.creadoEn).localeCompare(String(a.creadoEn)));
  return (
    <div className="calificacion-historial">
      <h3>Historial de versiones</h3>
      <ol aria-label="Historial de versiones">
        {ordenadas.map((v, i) => (
          <li key={`${v.creadoEn}-${i}`}>
            <small>{formatFechaVisual(v.creadoEn, true)}</small>
            <Estrellas puntaje={v.nota} />
            {v.comentario && <p>{v.comentario}</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function CalificacionServicio({ solicitud, puedeCalificar = false, ahora }) {
  // Solo se puede calificar desde RESUELTA: una nota en EN_ATENCION indica que el caso se reabrió
  const reabiertaEnAtencion = estadoApiDe(solicitud) === 'EN_ATENCION' && Boolean(solicitud?.calificacion);
  const visible = Boolean(solicitud) && (esCalificable(solicitud) || reabiertaEnAtencion);
  const plazoVigente = visible && !reabiertaEnAtencion && plazoCalificacionVigente(solicitud, ahora ?? new Date());
  const enReapertura = Boolean(solicitud?.reaperturaPendiente);
  const solicitudId = solicitud?.id;

  const [calificacion, setCalificacion] = useState(null);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState('');
  const [editando,     setEditando]     = useState(false);
  const [nota,         setNota]         = useState(0);
  const [comentario,   setComentario]   = useState('');
  const [enviando,     setEnviando]     = useState(false);
  const [errValidacion,setErrValidacion]= useState('');
  const toast = useToast();

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setCalificacion(await consultar(solicitudId));
    } catch {
      setError('No pudimos cargar la calificación. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }, [solicitudId]);

  useEffect(() => {
    if (visible) cargar();
  }, [visible, cargar]);

  if (!visible) return null;

  const puedeEscribir = puedeCalificar && plazoVigente && !enReapertura;

  const abrirEdicion = () => {
    setNota(calificacion.nota);
    setComentario(calificacion.comentario);
    setErrValidacion('');
    setEditando(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const datos = { nota, comentario: comentario.trim() };
    const msg = validarCalificacion(datos);
    if (msg) { setErrValidacion(msg); return; }

    setEnviando(true);
    setErrValidacion('');
    try {
      const guardada = calificacion ? await editar(solicitudId, datos) : await registrar(solicitudId, datos);
      setCalificacion(guardada);
      setEditando(false);
      toast.success(calificacion ? 'Calificación actualizada.' : '¡Gracias por calificar el servicio!');
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo guardar la calificación.'));
    } finally {
      setEnviando(false);
    }
  };

  const formulario = () => (
    <form className="calificacion-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="calificacion-estrellas">
        <legend>¿Cómo calificarías la atención recibida?</legend>
        <div className="calificacion-opciones">
          {PUNTAJES.map((n) => (
            <label key={n} className={n <= nota ? 'activa' : ''} title={CALIFICACION.etiquetas[n]}>
              <input
                type="radio"
                name="calificacion-nota"
                className="sr-only"
                value={n}
                checked={nota === n}
                onChange={() => { setNota(n); setErrValidacion(''); }}
                aria-label={`${n} de ${CALIFICACION.puntajeMax}`}
                aria-describedby={nota === n ? 'calificacion-etiqueta-elegida' : undefined}
              />
              <span aria-hidden="true">★</span>
            </label>
          ))}
          <span id="calificacion-etiqueta-elegida" className="calificacion-etiqueta" aria-live="polite">
            {CALIFICACION.etiquetas[nota] ?? ''}
          </span>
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

      {errValidacion && (
        <div className="message error" role="alert">
          <Icon name="alert" /><div><strong>{errValidacion}</strong></div>
        </div>
      )}

      <Button type="submit" full disabled={enviando || !nota}>
        {enviando ? 'Enviando…' : editando ? 'Guardar cambios' : 'Enviar calificación'}
      </Button>
      {editando && (
        <Button variant="ghost" full onClick={() => setEditando(false)} disabled={enviando}>
          Cancelar
        </Button>
      )}
    </form>
  );

  const lectura = () => (
    <div className="calificacion-lectura">
      <Estrellas puntaje={calificacion.nota} />
      {calificacion.comentario && <p className="calificacion-comentario">“{calificacion.comentario}”</p>}
      {calificacion.creadoEn && (
        <small className="muted-note">Calificada el {formatFechaVisual(calificacion.creadoEn)}</small>
      )}
      {puedeCalificar && reabiertaEnAtencion && <p className="muted-note">{MENSAJE_REABIERTA}</p>}
      {puedeCalificar && !reabiertaEnAtencion && !plazoVigente && <p className="muted-note">{MENSAJE_PLAZO_CALIFICAR_TERMINADO}</p>}
      {puedeCalificar && plazoVigente && enReapertura && <p className="muted-note">{MENSAJE_REAPERTURA}</p>}
      {puedeEscribir && (
        <Button variant="secondary" full onClick={abrirEdicion}>Editar calificación</Button>
      )}
      {calificacion.historial.length > 1 && <HistorialCalificacion versiones={calificacion.historial} />}
    </div>
  );

  let contenido;
  if (loading) {
    contenido = <SkeletonFilas filas={2} columnas={2} />;
  } else if (error) {
    contenido = <ErrorState message={error} onRetry={cargar} compact />;
  } else if (calificacion) {
    contenido = editando && puedeEscribir ? formulario() : lectura();
  } else if (reabiertaEnAtencion) {
    contenido = <p className="muted-note">{MENSAJE_REABIERTA}</p>;
  } else if (!plazoVigente) {
    contenido = <p className="muted-note">{MENSAJE_PLAZO_CALIFICAR_TERMINADO}</p>;
  } else if (!puedeCalificar) {
    contenido = <p className="muted-note">El solicitante aún no ha calificado este servicio.</p>;
  } else if (enReapertura) {
    contenido = <p className="muted-note">{MENSAJE_REAPERTURA}</p>;
  } else {
    contenido = formulario();
  }

  return (
    <section className="panel status-panel calificacion-panel" aria-labelledby="calificacion-titulo">
      <h2 id="calificacion-titulo" className="card-label">Calificación del servicio</h2>
      {contenido}
    </section>
  );
}
