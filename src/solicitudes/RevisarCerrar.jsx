import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSolicitudByCodigo as getMock, SOLICITUDES_MOCK } from '../mocks/solicitudes';
import {
  getSolicitudAny,
  getEvidencias,
  getHistorial,
  cambiarEstado,
} from '../services/solicitudes.js';
import { getErrorMessage } from '../services/apiClient.js';
import { avisarCambioSolicitudes } from '../services/eventosSolicitudes.js';
import { formatFechaVisual } from '../services/mappers.js';
import { estadoApiDe } from '../routes/vistasRapidas';
import { useMigaActual } from '../hooks/useMigaActual';
import PageHead from '../components/PageHead';
import Button from '../components/Button';
import Badge from '../components/Badge';
import PlazoSolicitud from '../components/PlazoSolicitud';
import Icon from '../components/Icon';
import { SkeletonDetalle } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import EmptyState from '../components/EmptyState';
import EvidenciasGaleria from '../components/EvidenciasGaleria';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import PanelReapertura from '../components/PanelReapertura';
import './solicitudes.css';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

export default function RevisarCerrar() {
  const { id }     = useParams();
  const navigate   = useNavigate();

  const [solicitud,   setSolicitud]   = useState(null);
  const [evidencias,  setEvidencias]  = useState([]);
  const [historial,   setHistorial]   = useState([]);

  const [loading,     setLoading]     = useState(true);
  const [errLoad,     setErrLoad]     = useState('');
  const [observacion, setObservacion] = useState('');
  const [modalOpen,   setModalOpen]   = useState(false);
  const [submitting,  setSubmitting]  = useState(false);
  const [errSubmit,   setErrSubmit]   = useState('');
  const [cerradaExito,setCerradaExito]= useState(false);
  const toast = useToast();

  const cargar = useCallback(() => {
    setLoading(true);
    setErrLoad('');

    if (USE_MOCKS) {
      const s = getMock(id);
      if (!s) {
        setErrLoad('No encontramos la solicitud que buscas.');
      } else {
        setSolicitud(s);
        setEvidencias(s.evidencias || []);
        setHistorial([
          { id: 1, estadoOrigen: 'En atención', estadoDestino: 'Resuelta', cambiadoPor: s.responsable, observacion: 'Solución registrada', tiempo: s.fecha },
          { id: 2, estadoOrigen: 'Asignada', estadoDestino: 'En atención', cambiadoPor: s.responsable, observacion: 'Inicio de labores', tiempo: s.fecha },
        ]);
      }
      setLoading(false);
      return;
    }

    getSolicitudAny(id)
      .then((sol) => {
        setSolicitud(sol);
        return Promise.allSettled([
          getEvidencias(sol.id),
          getHistorial(sol.id),
        ]);
      })
      .then(([resEvi, resHist]) => {
        if (resEvi.status === 'fulfilled') setEvidencias(resEvi.value || []);
        if (resHist.status === 'fulfilled') setHistorial(resHist.value || []);
      })
      .catch(() => {
        setErrLoad('No pudimos cargar la información para la revisión. Revisa tu conexión e inténtalo de nuevo.');
      })
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  // Con una reapertura pendiente la tarea es decidirla, no cerrar (RN-016). Tras rechazarla
  // (reaperturaPendiente pasa a false) vuelve a ser "Revisar y cerrar".
  const revisandoReapertura = Boolean(solicitud?.reaperturaPendiente)
    && !cerradaExito
    && estadoApiDe(solicitud) === 'RESUELTA';
  useMigaActual(revisandoReapertura ? 'Revisar reapertura' : '');

  const handleDecisionReapertura = (decision) => {
    // Aprobada: el caso vuelve a atención y ya no hay nada que cerrar aquí
    if (decision === 'APROBAR') {
      navigate(`/solicitudes/${solicitud.codigo}`);
      return;
    }
    // Rechazada: sigue Resuelta y ya se puede cerrar
    setSolicitud((prev) => ({ ...prev, reaperturaPendiente: false, reaperturaId: null }));
  };

  const handleConfirmarCierre = async () => {
    setModalOpen(false);
    if (solicitud.reaperturaPendiente) return;
    setSubmitting(true);
    setErrSubmit('');

    if (USE_MOCKS) {
      const target = SOLICITUDES_MOCK.find((s) => s.codigo === (solicitud.codigo || id));
      const cierre = { estado: 'Cerrada', estadoApi: 'CERRADA', tipoCierre: 'RESUELTA', cerradaEn: new Date().toISOString() };
      if (target) Object.assign(target, cierre);
      setSolicitud((prev) => ({ ...prev, ...cierre }));
      setCerradaExito(true);
      avisarCambioSolicitudes();
      toast.success(`Solicitud ${solicitud.codigo} cerrada con éxito.`);
      setSubmitting(false);
      return;
    }

    try {
      // Invocar PUT /api/solicitudes/{id}/estado con CERRADA
      const updated = await cambiarEstado(solicitud.id, 'CERRADA', {
        observacion: observacion.trim() || 'Conformidad de servicio otorgada por el supervisor.',
        tipoCierre: 'RESUELTA',
      });

      setSolicitud(updated);
      setCerradaExito(true);
      avisarCambioSolicitudes();
      toast.success(`Solicitud ${updated?.codigo || solicitud.codigo} cerrada con éxito.`);
    } catch (err) {
      setErrSubmit(getErrorMessage(err, 'No se pudo cerrar la solicitud. Verifica permisos o estado.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="narrow-page">
        <SkeletonDetalle />
      </div>
    );
  }

  if (errLoad || !solicitud) {
    return (
      <div className="narrow-page">
        <ErrorState message={errLoad || 'No encontramos la solicitud que buscas.'} onRetry={errLoad ? cargar : undefined} />
        <Button variant="secondary" onClick={() => navigate('/supervisor/solicitudes')}>Volver a solicitudes</Button>
      </div>
    );
  }

  // Validación de Regla RN-007: Solo solicitudes en RESUELTA pueden cerrarse
  const esResuelta = USE_MOCKS
    ? (solicitud.estado === 'Resuelta')
    : (solicitud.estadoApi === 'RESUELTA' || solicitud.estado === 'Resuelta');

  if (!esResuelta && !cerradaExito) {
    return (
      <div className="narrow-page">
        <button
          type="button"
          className="back-link"
          onClick={() => navigate('/supervisor/solicitudes')}
        >
          <Icon name="arrow" size={18} /> Volver a solicitudes
        </button>

        <PageHead title="Revisión no disponible" text="Control de conformidad de servicio." />

        <div className="message error" role="alert" style={{ padding: '20px' }}>
          <Icon name="alert" size={24} />
          <div>
            <strong style={{ fontSize: '15px' }}>Restricción de cierre</strong>
            <p style={{ margin: '6px 0 16px 0', lineHeight: 1.5 }}>
              Solo una solicitud con estado <strong>Resuelta</strong> puede ser cerrada formalmente tras la conformidad del servicio.
              El estado actual de esta solicitud es <strong>{solicitud.estado}</strong>.
            </p>
            <Button onClick={() => navigate(`/solicitudes/${solicitud.codigo}`)}>
              Ver detalle de la solicitud
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="narrow-page">
      <button
        type="button"
        className="back-link"
        onClick={() => navigate('/supervisor/solicitudes')}
      >
        <Icon name="arrow" size={18} /> Volver a solicitudes
      </button>

      {revisandoReapertura ? (
        <PageHead
          title="Revisar reapertura"
          text="El solicitante pidió reabrir el caso. Decide si vuelve a atención o sigue resuelto."
        />
      ) : (
        <PageHead
          title="Revisar y cerrar solicitud"
          text="Verifica la solución técnica y evidencias antes de otorgar la conformidad formal."
        />
      )}

      {/* Tras el cierre: la confirmación va en un toast; aquí quedan el estado y los siguientes pasos */}
      {cerradaExito && (
        <section className="panel" style={{ padding: '20px', marginBottom: '24px' }}>
          <p style={{ margin: '0 0 14px 0' }}>
            La solicitud <strong>{solicitud.codigo}</strong> está en estado <strong>Cerrada</strong>. El historial queda archivado con conformidad de supervisión.
          </p>
          <div className="row wrap">
            <Button onClick={() => navigate(`/solicitudes/${solicitud.codigo}`)}>
              Ver detalle final
            </Button>
            <Button variant="secondary" onClick={() => navigate('/supervisor/solicitudes')}>
              Ir a la bandeja
            </Button>
          </div>
        </section>
      )}

      {/* Error al intentar cerrar */}
      {errSubmit && (
        <div className="message error" role="alert" style={{ marginBottom: '20px' }}>
          <Icon name="alert" />
          <div><strong>Error al cerrar la solicitud</strong><p>{errSubmit}</p></div>
        </div>
      )}

      {!cerradaExito && solicitud.reaperturaPendiente && (
        <PanelReapertura solicitud={solicitud} onDecidida={handleDecisionReapertura} />
      )}

      {/* Datos del servicio y técnico */}
      <section className="panel info-panel resumen-solicitud" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
          <div className="row wrap">
            <span className="code">{solicitud.codigo}</span>
            <Badge texto={solicitud.estado} />
            {solicitud.prioridad && <Badge texto={solicitud.prioridad} />}
          </div>
          <small className="muted-note">
            Técnico responsable: <strong>{solicitud.responsable || 'No indicado'}</strong>
          </small>
        </div>

        <h2>{solicitud.titulo}</h2>
        <div className="info-grid">
          <div><small>Categoría</small><span>{solicitud.categoria || '—'}</span></div>
          <div><small>Ubicación</small><span>{solicitud.ubicacion || '—'}</span></div>
          <div><small>Solicitante</small><span>{solicitud.solicitante || '—'}</span></div>
          <div><small>Fecha registro</small><span>{solicitud.fecha || formatFechaVisual(solicitud.creadoEn)}</span></div>
          <PlazoSolicitud solicitud={solicitud} />
        </div>

        <div className="description" style={{ marginTop: '14px' }}>
          <small>Descripción del problema reportado</small>
          <p style={{ margin: '4px 0 0 0', fontSize: '13px', lineHeight: 1.5 }}>
            {solicitud.descripcion}
          </p>
        </div>
      </section>

      {/* Solución técnica registrada por el técnico */}
      <section className="panel info-panel" style={{ marginBottom: '20px' }}>
        <h2 style={{ fontSize: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Icon name="check" size={18} /> Solución técnica documentada por el técnico
        </h2>

        <div style={{ background: '#f5f9f7', border: '1px solid #cce2d6', padding: '16px', borderRadius: '8px', marginTop: '10px' }}>
          <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.6, color: 'var(--carbon)' }}>
            {solicitud.solucion || <em className="muted-note">No se registró texto de solución.</em>}
          </p>
        </div>
      </section>

      {/* Evidencias adjuntas */}
      <section className="panel info-panel" style={{ marginBottom: '20px' }}>
        <h2 style={{ fontSize: '16px' }}>Evidencias fotográficas / documentales</h2>
        {evidencias.length === 0 ? (
          <EmptyState icon="image" title="Sin evidencias" text="No se adjuntaron archivos de evidencia a esta solicitud." compact />
        ) : (
          <EvidenciasGaleria evidencias={evidencias} solicitud={solicitud} style={{ marginTop: '12px' }} />
        )}
      </section>

      {/* Historial de transiciones */}
      <section className="panel timeline" style={{ marginBottom: '24px' }}>
        <h2 style={{ fontSize: '16px' }}>Trazabilidad del ciclo de atención</h2>
        {historial.length === 0 ? (
          <EmptyState title="Sin registros en el historial" compact />
        ) : (
          [...historial].reverse().map((h, idx) => (
            <div className="timeline-item" key={h.id ?? idx}>
              <div className={`timeline-dot ${idx === 0 ? 'active' : ''}`}>
                {idx === 0 && <Icon name="check" size={12} />}
              </div>
              <div>
                <strong>{h.estadoOrigen} → {h.estadoDestino}</strong>
                {/* Actor y observación en líneas separadas; sin actor, solo la observación */}
                {(h.actorNombre || h.cambiadoPor) && <p>Registrado por {h.actorNombre || h.cambiadoPor}</p>}
                {h.observacion && <p>{h.observacion}</p>}
                <small>{h.tiempo || h.cambiadoEn || ''}</small>
              </div>
            </div>
          ))
        )}
      </section>

      {/* Formulario de cierre si aún no está cerrada */}
      {!cerradaExito && (
        <section className="panel" style={{ padding: '24px', marginBottom: '24px' }}>
          <h2 style={{ fontSize: '16px', margin: '0 0 8px 0' }}>Dictamen de conformidad</h2>
          <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 16px 0' }}>
            Ingresa una observación formal de cierre antes de archivar la solicitud.
          </p>

          <label className="field">
            <span className="field-label">Observación de conformidad del supervisor (opcional)</span>
            <textarea
              rows={3}
              placeholder="Ej. Servicio verificado en sitio. El equipo opera correctamente y el usuario manifestó conformidad."
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
          </label>

          {solicitud.reaperturaPendiente && (
            <p className="aviso-neutro" style={{ margin: '16px 0 0' }} id="cierre-bloqueado">
              <Icon name="alert" size={16} />
              Hay una reapertura pendiente de decisión
            </p>
          )}

          <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button
              variant="secondary"
              onClick={() => navigate('/supervisor/solicitudes')}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              icon="check"
              disabled={submitting || solicitud.reaperturaPendiente}
              onClick={() => setModalOpen(true)}
            >
              {submitting ? 'Cerrando…' : 'Cerrar solicitud formalmente'}
            </Button>
          </div>
        </section>
      )}

      {/* Modal de confirmación de cierre */}
      <ConfirmModal
        isOpen={modalOpen}
        title="¿Confirmar cierre definitivo de la solicitud?"
        message={`Confirma que la solución de la solicitud ${solicitud.codigo} fue revisada y cumple con la calidad requerida. Esta acción dará por finalizado el servicio formalmente.`}
        confirmText="Aprobar y cerrar"
        cancelText="Volver a revisar"
        isDestructive={false}
        icon="check"
        onConfirm={handleConfirmarCierre}
        onCancel={() => setModalOpen(false)}
      />
    </div>
  );
}
