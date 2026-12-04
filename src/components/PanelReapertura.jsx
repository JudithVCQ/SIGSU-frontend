/** Decisión del supervisor sobre una reapertura pendiente (RN-016). */
import { useState } from 'react';
import Button from './Button';
import { useToast } from './Toast';
import { features } from '../config/features';
import { consultarPendienteId, decidir } from '../services/reaperturas.js';
import { mensajeBackend } from '../solicitudes/mensajeBackend';

const MAX_MOTIVO = 250;

export const MENSAJE_DECISION_NO_DISPONIBLE =
  'La decisión de reaperturas se habilitará cuando el backend publique el endpoint de consulta';

export default function PanelReapertura({ solicitud, onDecidida }) {
  const [motivo,   setMotivo]   = useState('');
  const [error,    setError]    = useState('');
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  const resolver = async (decision) => {
    const texto = motivo.trim();
    if (!texto) {
      setError('Escribe el motivo de la decisión.');
      return;
    }
    setError('');
    setEnviando(true);
    try {
      const reaperturaId = await consultarPendienteId(solicitud.id);
      await decidir(solicitud.id, reaperturaId, { decision, motivo: texto });
      toast.success(decision === 'APROBAR'
        ? 'Reapertura aprobada. El caso vuelve a atención.'
        : 'Reapertura rechazada.');
      onDecidida(decision);
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo registrar la decisión.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="panel panel-reapertura" aria-labelledby="reapertura-titulo">
      <h2 id="reapertura-titulo">Reapertura solicitada</h2>
      {!features.decidirReapertura ? (
        <p className="muted-note">{MENSAJE_DECISION_NO_DISPONIBLE}</p>
      ) : (
        <>
          <p className="muted-note">
            El solicitante pide reabrir el caso. Al aprobar, vuelve a atención con el mismo responsable y plazos.
          </p>
          <div className={`field${error ? ' field-error' : ''}`}>
            <label className="field-label" htmlFor="reapertura-motivo">Motivo de la decisión *</label>
            <textarea
              id="reapertura-motivo"
              value={motivo}
              maxLength={MAX_MOTIVO}
              aria-invalid={Boolean(error)}
              onChange={(e) => { setMotivo(e.target.value); setError(''); }}
              disabled={enviando}
            />
            {error && <span className="error-text" role="alert">{error}</span>}
            <small className="muted-note">{motivo.length}/{MAX_MOTIVO}</small>
          </div>
          <div className="panel-reapertura-acciones">
            <Button variant="secondary" onClick={() => resolver('RECHAZAR')} disabled={enviando}>
              Rechazar
            </Button>
            <Button onClick={() => resolver('APROBAR')} disabled={enviando}>
              Aprobar
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
