/** Decisión del supervisor sobre una reapertura pendiente (RN-016, RF-045). */
import { useRef, useState } from 'react';
import Button from './Button';
import Icon from './Icon';
import { useToast } from './Toast';
import { decidir, MAX_MOTIVO_REAPERTURA } from '../services/reaperturas.js';
import { mensajeBackend } from '../solicitudes/mensajeBackend';

export default function PanelReapertura({ solicitud, onDecidida }) {
  const [motivo,   setMotivo]   = useState('');
  const [error,    setError]    = useState('');
  const [errorEnvio, setErrorEnvio] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enCurso = useRef(false); // evita el doble envío antes de que se vuelva a pintar
  const toast = useToast();

  const resolver = async (decision) => {
    if (enCurso.current) return;
    const texto = motivo.trim();
    if (!texto) {
      setError('Escribe el motivo de la decisión.');
      return;
    }
    setError('');
    setErrorEnvio('');
    enCurso.current = true;
    setEnviando(true);
    try {
      await decidir(solicitud.id, solicitud.reaperturaId, { decision, motivo: texto });
      toast.success(decision === 'APROBAR'
        ? 'Reapertura aprobada. El caso vuelve a En atención.'
        : 'Reapertura rechazada. El caso sigue Resuelta.');
      onDecidida(decision);
    } catch (err) {
      setErrorEnvio(mensajeBackend(err, 'No se pudo registrar la decisión.'));
    } finally {
      enCurso.current = false;
      setEnviando(false);
    }
  };

  return (
    <section className="panel panel-reapertura" aria-labelledby="reapertura-titulo">
      <h2 id="reapertura-titulo">Reapertura solicitada</h2>
      <p className="muted-note">
        El solicitante pide reabrir el caso. Si apruebas, vuelve a En atención con el mismo
        responsable y plazos. Si rechazas, sigue Resuelta y podrás cerrarlo.
      </p>
      {errorEnvio && (
        <div className="message error" role="alert">
          <Icon name="alert" />
          <div><strong>No se registró la decisión</strong><p>{errorEnvio}</p></div>
        </div>
      )}
      <div className={`field${error ? ' field-error' : ''}`}>
        <label className="field-label" htmlFor="reapertura-motivo">Motivo de la decisión *</label>
        <textarea
          id="reapertura-motivo"
          value={motivo}
          maxLength={MAX_MOTIVO_REAPERTURA}
          aria-invalid={Boolean(error)}
          onChange={(e) => { setMotivo(e.target.value); setError(''); }}
          disabled={enviando}
        />
        {error && <span className="error-text" role="alert">{error}</span>}
        <small className="muted-note">{motivo.length}/{MAX_MOTIVO_REAPERTURA}</small>
      </div>
      <div className="panel-reapertura-acciones">
        <Button variant="secondary" onClick={() => resolver('RECHAZAR')} disabled={enviando}>
          Rechazar
        </Button>
        <Button onClick={() => resolver('APROBAR')} disabled={enviando}>
          Aprobar
        </Button>
      </div>
    </section>
  );
}
