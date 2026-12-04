/** Confirmar que una solicitud duplica a otra del mismo solicitante (RN-015). */
import { useState } from 'react';
import Button from './Button';
import FormModal from './FormModal';
import { useToast } from './Toast';
import { confirmarDuplicado, MAX_MOTIVO_DUPLICADO } from '../services/solicitudes.js';
import { mensajeBackend } from '../solicitudes/mensajeBackend';

function Caso({ rotulo, solicitud }) {
  return (
    <div className="duplicado-caso">
      <dt>{rotulo}</dt>
      <dd>
        <span className="duplicados-codigo">{solicitud.codigo}</span>
        <span>{solicitud.titulo}</span>
      </dd>
    </div>
  );
}

export default function ModalDuplicado({ solicitud, principal, onCancelar, onConfirmado }) {
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  const enviar = async (e) => {
    e.preventDefault();
    if (!motivo.trim()) {
      setError('Escribe el motivo.');
      return;
    }
    setEnviando(true);
    try {
      await confirmarDuplicado(solicitud.id, { solicitudPrincipalId: principal.id, motivo });
      toast.success(`${solicitud.codigo} se cerró como duplicada de ${principal.codigo}.`);
      onConfirmado();
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo confirmar el duplicado.'));
      setEnviando(false);
    }
  };

  return (
    <FormModal
      title="Marcar como duplicada"
      onClose={onCancelar}
      onSubmit={enviar}
      hasChanges={Boolean(motivo.trim())}
      isSubmitting={enviando}
      actions={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose} disabled={enviando}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Confirmar duplicado'}</Button>
        </>
      )}
    >
      <dl className="duplicado-casos">
        <Caso rotulo="Se cerrará" solicitud={solicitud} />
        <Caso rotulo="Principal" solicitud={principal} />
      </dl>
      <div className={`field${error ? ' field-error' : ''}`}>
        <label className="field-label" htmlFor="duplicado-motivo">Motivo *</label>
        <textarea
          id="duplicado-motivo"
          value={motivo}
          maxLength={MAX_MOTIVO_DUPLICADO}
          aria-invalid={Boolean(error)}
          onChange={(e) => { setMotivo(e.target.value); setError(''); }}
          disabled={enviando}
        />
        {error && <span className="error-text" role="alert">{error}</span>}
        <small className="muted-note">{motivo.length}/{MAX_MOTIVO_DUPLICADO}</small>
      </div>
    </FormModal>
  );
}
