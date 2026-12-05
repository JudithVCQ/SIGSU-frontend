/**
 * Invitación a calificar en las listas del solicitante.
 * `enlace={false}` cuando la fila entera ya es un botón que abre el detalle.
 */
import { Link } from 'react-router-dom';
import { invitaACalificar } from '../services/calificaciones.js';

const TEXTO = 'Califica la atención';

export default function EtiquetaCalificar({ solicitud, enlace = true }) {
  if (!invitaACalificar(solicitud)) return null;
  if (!enlace) return <span className="etiqueta-calificar">{TEXTO}</span>;
  return (
    <Link to={`/solicitudes/${solicitud.codigo}`} className="etiqueta-calificar">
      {TEXTO}<span className="sr-only"> de {solicitud.codigo}</span>
    </Link>
  );
}
