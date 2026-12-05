/** Confirmar que una solicitud duplica a otra del mismo solicitante (RN-015). */
import { useRef, useState } from 'react';
import Button from './Button';
import FormModal from './FormModal';
import Icon from './Icon';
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
  const [errorEnvio, setErrorEnvio] = useState(''); // error del backend, dentro del modal
  const [enviando, setEnviando] = useState(false);
  // Bloquea un segundo envío antes de que el botón se vuelva a pintar deshabilitado
  const enCurso = useRef(false);
  const toast = useToast();

  const enviar = async (e) => {
    e.preventDefault();
    if (enCurso.current) return;
    if (!motivo.trim()) {
      setError('Escribe el motivo.');
      return;
    }
    enCurso.current = true;
    setEnviando(true);
    setErrorEnvio('');
    try {
      await confirmarDuplicado(solicitud.id, { solicitudPrincipalId: principal.id, motivo });
      toast.success(`${solicitud.codigo} se cerró como duplicada de ${principal.codigo}.`);
      onConfirmado();
    } catch (err) {
      setErrorEnvio(mensajeBackend(err, 'No se pudo confirmar el duplicado.'));
      enCurso.current = false;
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
      {errorEnvio && (
        <div className="message error" role="alert">
          <Icon name="alert" />
          <div><strong>No se confirmó el duplicado</strong><p>{errorEnvio}</p></div>
        </div>
      )}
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
