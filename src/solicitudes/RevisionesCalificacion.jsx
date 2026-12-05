/** /supervisor/revisiones — Revisiones abiertas por calificación baja (RN-018, RN-019). */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import '../components/tabla.css';
import './revisiones.css';
import PageHead from '../components/PageHead';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import FormModal from '../components/FormModal';
import { SkeletonFilas } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { getErrorMessage } from '../services/apiClient.js';
import { listar, cerrar, validarCierre, MAX_CAUSA } from '../services/revisiones.js';
import { formatearFechaHoraLima } from '../config/vigencia';
import { revisionVencida } from '../utils/plazoSolicitud';
import { mensajeBackend } from './mensajeBackend';

const fecha = (valor) => formatearFechaHoraLima(new Date(valor || NaN)) || '—';

function EnlaceSolicitud({ codigo }) {
  return codigo
    ? <Link className="enlace-codigo" to={`/solicitudes/${encodeURIComponent(codigo)}`}>{codigo}</Link>
    : '—';
}

function Vence({ revision }) {
  return (
    <span className="revision-vence">
      {fecha(revision.venceEn)}
      {revisionVencida(revision) && <Badge texto="Vencida" />}
    </span>
  );
}

function ModalCierre({ revision, onCancelar, onCerrada }) {
  const [causa, setCausa] = useState('');
  const [accion, setAccion] = useState('');
  const [errores, setErrores] = useState({});
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  const enviar = async (e) => {
    e.preventDefault();
    const invalidos = validarCierre({ causa, accion });
    setErrores(invalidos);
    if (Object.keys(invalidos).length > 0) return;
    setEnviando(true);
    try {
      await cerrar(revision.id, { causa, accion });
      toast.success('Revisión cerrada.');
      onCerrada(revision.id);
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo cerrar la revisión.'));
      setEnviando(false);
    }
  };

  const limpiar = (campo) => setErrores((actual) => ({ ...actual, [campo]: undefined }));

  return (
    <FormModal
      title={`Cerrar revisión de ${revision.solicitudCodigo}`}
      onClose={onCancelar}
      onSubmit={enviar}
      hasChanges={Boolean(causa.trim() || accion.trim())}
      isSubmitting={enviando}
      actions={({ requestClose }) => (
        <>
          <Button variant="secondary" onClick={requestClose} disabled={enviando}>Cancelar</Button>
          <Button type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Cerrar revisión'}</Button>
        </>
      )}
    >
      <div className={`field${errores.causa ? ' field-error' : ''}`}>
        <label className="field-label" htmlFor="revision-causa">Causa *</label>
        <textarea
          id="revision-causa"
          value={causa}
          maxLength={MAX_CAUSA}
          aria-invalid={Boolean(errores.causa)}
          onChange={(e) => { setCausa(e.target.value); limpiar('causa'); }}
          disabled={enviando}
        />
        {errores.causa && <span className="error-text" role="alert">{errores.causa}</span>}
        <small className="muted-note">{causa.length}/{MAX_CAUSA}</small>
      </div>
      <div className={`field${errores.accion ? ' field-error' : ''}`}>
        {/* RN-019: acción correctiva o justificación de no intervención */}
        <label className="field-label" htmlFor="revision-accion">Acción correctiva o justificación *</label>
        <textarea
          id="revision-accion"
          value={accion}
          aria-invalid={Boolean(errores.accion)}
          onChange={(e) => { setAccion(e.target.value); limpiar('accion'); }}
          disabled={enviando}
        />
        {errores.accion && <span className="error-text" role="alert">{errores.accion}</span>}
      </div>
    </FormModal>
  );
}

export default function RevisionesCalificacion() {
  const [revisiones, setRevisiones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [enCierre, setEnCierre] = useState(null);

  const cargar = useCallback(() => {
    setCargando(true);
    setError('');
    return listar()
      .then(setRevisiones)
      .catch((e) => setError(getErrorMessage(e)))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const quitar = (id) => {
    setRevisiones((actual) => actual.filter((r) => r.id !== id));
    setEnCierre(null);
  };

  const boton = (r, props) => (
    <Button variant="secondary" onClick={() => setEnCierre(r)} {...props}>
      Cerrar revisión
    </Button>
  );

  let contenido;
  if (cargando) contenido = <SkeletonFilas filas={4} columnas={4} />;
  else if (error) contenido = <ErrorState message={error} onRetry={cargar} />;
  else if (revisiones.length === 0) {
    contenido = <EmptyState icon="check" title="No hay calificaciones bajas pendientes" />;
  } else {
    contenido = (
      <>
        <div className="desktop-table" role="region" tabIndex={0} aria-label="Tabla de revisiones">
          <table>
            <thead>
              <tr>
                <th>Solicitud</th>
                <th>Creada</th>
                <th>Vence</th>
                <th><span className="sr-only">Acción</span></th>
              </tr>
            </thead>
            <tbody>
              {revisiones.map((r) => (
                <tr key={r.id}>
                  <td><EnlaceSolicitud codigo={r.solicitudCodigo} /></td>
                  <td>{fecha(r.creadoEn)}</td>
                  <td><Vence revision={r} /></td>
                  <td className="celda-accion">{boton(r, { size: 'sm' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mobile-cards">
          {revisiones.map((r) => (
            <article className="request-card" key={r.id}>
              <div className="request-card-head">
                <EnlaceSolicitud codigo={r.solicitudCodigo} />
              </div>
              <div className="request-meta">
                <div><small>Creada</small><span>{fecha(r.creadoEn)}</span></div>
                <div><small>Vence</small><Vence revision={r} /></div>
              </div>
              {boton(r, { full: true })}
            </article>
          ))}
        </div>
      </>
    );
  }

  return (
    <div>
      <PageHead title="Calificaciones bajas" text="Revisa los casos con nota 1 o 2 y registra la acción correctiva o la justificación." />
      <section className="panel table-panel revisiones-panel">{contenido}</section>
      {enCierre && <ModalCierre revision={enCierre} onCancelar={() => setEnCierre(null)} onCerrada={quitar} />}
    </div>
  );
}
