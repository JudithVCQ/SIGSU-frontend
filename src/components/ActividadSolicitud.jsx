/**
 * ActividadSolicitud.jsx — Una sola línea de tiempo que mezcla el historial de
 * estados y los comentarios, ordenada por fecha. El primer evento es siempre
 * "Solicitud registrada por <solicitante>" (derivado de creadoEn).
 * El historial pasa por prepararHistorial: entradas sin cambio de estado como evento
 * (sin flecha) y sin duplicar la entrada de cambio contigua.
 * La usan el detalle (Actividad) y RevisarCerrar (Trazabilidad del ciclo de atención).
 */
import Icon from './Icon';
import { prepararHistorial } from '../utils/historialEstados';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import Button from './Button';

const ts = (d) => {
  if (!d) return null;
  const t = d instanceof Date ? d.getTime() : new Date(d).getTime();
  return Number.isNaN(t) ? null : t;
};

const iniciales = (name) => {
  if (!name) return 'U';
  return name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
};

/** Devuelve los eventos en orden cronológico ascendente (el más antiguo primero). */
export function construirActividad({ solicitud, historial = [], comentarios = [] }) {
  const eventos = [];

  eventos.push({
    key: 'registro',
    tipo: 'registro',
    texto: solicitud?.solicitante
      ? `Solicitud registrada por ${solicitud.solicitante}`
      : 'Solicitud registrada',
    tiempo: solicitud?.fecha ?? '',
    orden: ts(solicitud?.creadoEn) ?? -Infinity,
    seq: 0,
  });

  prepararHistorial(historial).forEach((h) => {
    eventos.push({
      key: h.key,
      tipo: h.tipo, // 'estado' (Origen → Destino) | 'evento' (sin cambio de estado)
      texto: h.titulo,
      detalle: h.detalle,
      autor: h.autor,
      tiempo: h.tiempo,
      orden: h.orden,
      seq: 1 + h.seq,
    });
  });

  comentarios.forEach((c, i) => {
    eventos.push({
      key: `c-${c.id ?? i}`,
      tipo: 'comentario',
      texto: c.texto,
      autor: c.nombre,
      rol: c.rol,
      tiempo: c.tiempo,
      orden: ts(c.creadoEn) ?? Infinity,
      seq: 1000 + i,
    });
  });

  // El registro siempre va primero; el resto por fecha (los sin fecha, al final en su orden)
  return eventos.sort((a, b) => {
    if (a.tipo === 'registro') return -1;
    if (b.tipo === 'registro') return 1;
    if (a.orden !== b.orden) return a.orden < b.orden ? -1 : 1;
    return a.seq - b.seq;
  });
}

export default function ActividadSolicitud({
  eventos,
  errores = [],
  onReintentar,
  children,
  titulo = 'Actividad',
}) {
  return (
    <section className="panel info-panel actividad" aria-labelledby="actividad-titulo">
      <h2 id="actividad-titulo">{titulo}</h2>
      {errores.filter(Boolean).map((msg) => (
        <ErrorState key={msg} message={msg} onRetry={onReintentar} compact />
      ))}
      {eventos.length === 0 ? (
        <EmptyState title="Aún no hay actividad" compact />
      ) : (
        <ol className="actividad-lista">
          {eventos.map((ev, i) => (
            <li
              key={ev.key}
              className={`actividad-item actividad-${ev.tipo}${i === eventos.length - 1 ? ' actividad-ultimo' : ''}`}
            >
              <span className="actividad-marca" aria-hidden="true">
                {ev.tipo === 'comentario'
                  ? <span className="avatar small">{iniciales(ev.autor)}</span>
                  : <span className="actividad-punto"><Icon name={ev.tipo === 'registro' ? 'file' : 'check'} size={12} /></span>}
              </span>
              <div className="actividad-cuerpo">
                {ev.tipo === 'comentario' ? (
                  <>
                    <div className="comment-head">
                      <strong>{ev.autor}</strong>
                      {ev.rol && <span>{ev.rol}</span>}
                      <small>{ev.tiempo}</small>
                    </div>
                    <p className="actividad-texto">{ev.texto}</p>
                  </>
                ) : (
                  <>
                    <strong className="actividad-titulo">{ev.texto}</strong>
                    {/* Actor y observación en líneas separadas; sin actor, solo la observación */}
                    {ev.autor && <p className="actividad-texto">Registrado por {ev.autor}</p>}
                    {ev.detalle && <p className="actividad-texto">{ev.detalle}</p>}
                    {ev.tiempo && <small className="actividad-fecha">{ev.tiempo}</small>}
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {children}
    </section>
  );
}

/** Cuadro para comentar, al final de la Actividad. */
export function FormularioActividad({ valor, onChange, onSubmit, enviando, etiqueta, placeholder, boton, nota }) {
  return (
    <form className="actividad-form" onSubmit={onSubmit}>
      <textarea
        aria-label={etiqueta}
        placeholder={placeholder}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      />
      {nota && <small className="actividad-nota">{nota}</small>}
      <Button type="submit" icon="send" disabled={enviando || !valor.trim()}>
        {boton}
      </Button>
    </form>
  );
}
