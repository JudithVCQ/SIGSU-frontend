/**
 * PlazoSolicitud.jsx — Plazo de la solicitud según la política de plazos (RN-011 a RN-014).
 *
 * - REGISTRADA: "Revisión inicial hasta <fecha y hora> (hora de Lima)", con `limiteRevision`.
 * - Clasificada: "Resolución hasta <fecha y hora> (hora de Lima)", con `limiteResolucion`.
 *   Ambos los calcula el backend; si no llegan (mocks) se calculan con la política de
 *   plazos y se rotulan "Calculado según la política de plazos".
 * - Vencida (RF-034): plazo incumplido y "Vencida hace X h hábiles" (no solo color); en la
 *   variante inline, el detalle completo va también como title. Revisión inicial vencida:
 *   "Plazo vencido". RESUELTA/CERRADA: tiempo real.
 * - Prioridad sin plazo definido: "Plazo no definido".
 * El cálculo está en utils/plazoSolicitud.js. Sin datos suficientes no renderiza nada.
 *
 * Variantes:
 *  - "info"   (por defecto): celda para `.info-grid` con etiqueta "Plazo".
 *  - "inline": fecha + texto en una línea compacta, para celdas de tabla.
 * `fallback` se renderiza cuando no hay plazo que mostrar (por defecto, nada).
 */
import { formatearFechaHoraLima } from '../config/vigencia';
import { describirPlazoSolicitud } from '../utils/plazoSolicitud';

const NOTA_CALCULADO = 'Calculado según la política de plazos';

function frasePlazo(plazo, fecha) {
  if (plazo.tipo === 'no-definido') return 'Plazo no definido';
  if (!fecha) return '';
  if (plazo.tipo === 'revision') return `Revisión inicial hasta ${fecha} (hora de Lima)`;
  if (plazo.vencido) return `Plazo incumplido: resolución hasta ${fecha} (hora de Lima)`;
  return `Resolución hasta ${fecha} (hora de Lima)`;
}

export default function PlazoSolicitud({ solicitud, variant = 'info', ahora, fallback = null }) {
  const plazo = describirPlazoSolicitud(solicitud, ahora instanceof Date ? ahora : new Date());
  if (!plazo) return fallback;

  const fecha = plazo.fecha ? formatearFechaHoraLima(plazo.fecha) : '';
  // En la variante "no-definido" el texto ya es la frase principal
  const texto = plazo.tipo === 'no-definido' ? '' : plazo.texto;
  const textoClass = `plazo-texto${plazo.vencido ? ' plazo-vencida' : ''}`;

  if (variant === 'inline') {
    return (
      <span className="plazo-inline" title={plazo.titulo || undefined}>
        {plazo.tipo === 'no-definido' && <span>{plazo.texto}</span>}
        {fecha && <span>{`${fecha} (hora de Lima)`}</span>}
        {plazo.calculado && <small className="plazo-texto">{NOTA_CALCULADO}</small>}
        {texto && <small className={textoClass}>{texto}</small>}
      </span>
    );
  }

  const frase = frasePlazo(plazo, fecha);
  return (
    <div className="plazo-info">
      <small>Plazo</small>
      {frase && <span>{frase}</span>}
      {plazo.calculado && <span className="plazo-texto">{NOTA_CALCULADO}</span>}
      {texto && <span className={textoClass}>{texto}</span>}
    </div>
  );
}
