import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Navigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLES, ESTADOS } from '../config/constants';
import { getSolicitudByCodigo as getMock } from '../mocks/solicitudes';
import {
  getSolicitudByCodigo,
  getSeguimientos,
  addSeguimiento,
  getEvidencias,
  getHistorial,
} from '../services/solicitudes.js';
import { formatFechaVisual } from '../services/mappers.js';
import Badge from '../components/Badge';
import PlazoSolicitud from '../components/PlazoSolicitud';
import Button from '../components/Button';
import Icon from '../components/Icon';
import { SkeletonDetalle } from '../components/Skeleton';
import ErrorState from '../components/ErrorState';
import EvidenciasGaleria from '../components/EvidenciasGaleria';
import ActividadSolicitud, { construirActividad, FormularioActividad } from '../components/ActividadSolicitud';
import SolicitudesSolicitantePanel from '../components/SolicitudesSolicitantePanel';
import CalificacionServicio from '../components/CalificacionServicio';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import { solicitar as solicitarReapertura } from '../services/reaperturas.js';
import { mensajeBackend } from './mensajeBackend';
import { nombreConVinculo } from '../utils/nombreConVinculo';
import ModalDuplicado from '../components/ModalDuplicado';
import { estadoApiDe } from '../routes/vistasRapidas';
import { esReasignable } from '../utils/reasignacion';
import './solicitudes.css';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

export default function DetalleSolicitud() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const { user }   = useAuth();

  const [solicitud,   setSolicitud]   = useState(null);
  const [seguimientos,setSeguimientos]= useState([]);
  const [evidencias,  setEvidencias]  = useState([]);
  const [historial,   setHistorial]   = useState([]);
  const [loading,     setLoading]     = useState(!USE_MOCKS);
  const [errSol,      setErrSol]      = useState('');
  const [errSeg,      setErrSeg]      = useState('');
  const [errEvi,      setErrEvi]      = useState('');
  const [errHist,     setErrHist]     = useState('');
  const [nuevoComentario, setNuevoComentario] = useState('');
  const [sendingComment,  setSendingComment]  = useState(false);
  const [modalReapertura, setModalReapertura] = useState(false);
  const [reabriendo,      setReabriendo]      = useState(false);
  const [principal,       setPrincipal]       = useState(null); // principal elegida para un duplicado
  const toast = useToast();

  // Seguimientos, evidencias e historial: cada uno falla por separado y se puede reintentar
  const cargarAnidados = useCallback((solicitudId) => {
    setErrSeg(''); setErrEvi(''); setErrHist('');
    return Promise.allSettled([
      getSeguimientos(solicitudId).then(setSeguimientos).catch(() => setErrSeg('No pudimos cargar los comentarios.')),
      getEvidencias(solicitudId).then(setEvidencias).catch(() => setErrEvi('No pudimos cargar las evidencias.')),
      getHistorial(solicitudId).then(setHistorial).catch(() => setErrHist('No pudimos cargar el historial.')),
    ]);
  }, []);

  const cargar = useCallback(() => {
    if (USE_MOCKS) {
      const s = getMock(id);
      setSolicitud(s ? { ...s } : s); // copia: así una recarga tras cambiarla se vuelve a pintar
      setSeguimientos(s?.comentarios ?? []);
      setEvidencias(s?.evidencias ?? []);
      // Timeline simulado (mocks no tienen historial real)
      setHistorial([]);
      return;
    }

    setLoading(true);
    setErrSol('');
    getSolicitudByCodigo(id)
      .then((s) => {
        setSolicitud(s);
        setLoading(false);
        cargarAnidados(s.id);
      })
      .catch((e) => {
        setErrSol(e?.status === 404
          ? 'No encontramos la solicitud que buscas.'
          : 'No pudimos cargar la solicitud. Revisa tu conexión e inténtalo de nuevo.');
        setLoading(false);
      });
  }, [id, cargarAnidados]);

  useEffect(() => { cargar(); }, [cargar]);

  const handleSendComment = async (e) => {
    e.preventDefault();
    if (!nuevoComentario.trim()) return;
    setSendingComment(true);
    try {
      if (USE_MOCKS) {
        setSeguimientos(prev => [...prev, {
          nombre: user?.nombre || 'Usuario',
          rol:    user?.rol === ROLES.SOLICITANTE ? 'Solicitante' : 'Personal',
          texto:  nuevoComentario.trim(),
          tiempo: 'Ahora',
        }]);
      } else {
        const nuevo = await addSeguimiento(solicitud.id, nuevoComentario.trim());
        setSeguimientos(prev => [...prev, nuevo]);
      }
      setNuevoComentario('');
    } catch (err) {
      alert(err.message ?? 'No se pudo enviar el comentario.');
    } finally {
      setSendingComment(false);
    }
  };

  const handleReapertura = async () => {
    setModalReapertura(false);
    setReabriendo(true);
    try {
      const reapertura = await solicitarReapertura(solicitud.id);
      setSolicitud((prev) => ({ ...prev, reaperturaPendiente: true, reaperturaId: reapertura?.id ?? null }));
      toast.success('Reapertura solicitada.');
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo solicitar la reapertura.'));
    } finally {
      setReabriendo(false);
    }
  };

  if (loading) return <div className="narrow-page"><SkeletonDetalle /></div>;
  if (errSol)  return (
    <div className="narrow-page">
      <ErrorState message={errSol} onRetry={cargar} />
      <Button variant="secondary" onClick={() => navigate(-1)}>Volver</Button>
    </div>
  );
  if (!solicitud) return null;

  const isSupervisor    = user?.rol === ROLES.SUPERVISOR;
  const isTecnico       = user?.rol === ROLES.TECNICO;
  const esMiSolicitud   = isTecnico
    && solicitud.responsableId != null
    && String(solicitud.responsableId) === String(user?.id);
  const isAdmin         = user?.rol === ROLES.ADMIN;

  // El técnico responsable trabaja la solicitud desde su pantalla de atención
  if (esMiSolicitud) {
    return <Navigate to={`/tecnico/atencion/${solicitud.codigo}`} replace />;
  }
  const isSolicitante   = user?.rol === ROLES.SOLICITANTE;
  // En mocks el login simulado no coincide con los solicitanteId de los datos: basta el rol.
  const esDuenoSolicitud = isSolicitante && (
    USE_MOCKS || solicitud.solicitanteId == null || String(solicitud.solicitanteId) === String(user?.id)
  );

  const estadoUi  = solicitud.estado ?? '';
  const puedeReabrir = esDuenoSolicitud && solicitud.estadoApi === 'RESUELTA' && !solicitud.reaperturaPendiente;

  const getBackPath = () => {
    if (isSupervisor) return '/supervisor/solicitudes';
    if (isTecnico)    return '/tecnico';
    return '/solicitante/solicitudes';
  };
  const getBackLabel = () => {
    if (isSupervisor) return 'Volver a solicitudes';
    if (isTecnico)    return 'Volver a mis asignaciones';
    return 'Volver a mis solicitudes';
  };
  const getInitials = (name) => {
    if (!name || name === 'Sin asignar') return 'U';
    return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
  };

  const eventos = construirActividad({
    solicitud,
    historial,
    comentarios: seguimientos,
  });

  const esPersonal = isSupervisor || isAdmin;
  const textosEstado = esPersonal ? {
    'Registrada':    'Pendiente de clasificar y asignar.',
    'En evaluación': 'Clasificada. Falta asignar un técnico.',
    'Asignada':      'Tiene responsable. La atención comenzará pronto.',
    'En atención':   'El técnico responsable está atendiendo la solicitud.',
    'Resuelta':      'El técnico documentó la solución. Pendiente de revisión y cierre.',
    'Cerrada':       'La solicitud fue cerrada. El historial queda disponible.',
  } : {
    'Registrada':    'Tu solicitud espera ser clasificada y asignada.',
    'En evaluación': 'Tu solicitud fue clasificada. Esperando asignación de técnico.',
    'Asignada':      'Ya tiene responsable. La atención comenzará pronto.',
    'En atención':   'El responsable está trabajando en tu solicitud.',
    'Resuelta':      'El servicio fue completado. Gracias por reportarlo.',
    'Cerrada':       'La solicitud fue cerrada. El historial queda disponible.',
  };
  // RESUELTA con una reapertura pendiente: el caso no está completado para el solicitante
  const textoEstado = !esPersonal && estadoApiDe(solicitud) === 'RESUELTA' && solicitud.reaperturaPendiente
    ? 'Pediste reabrir el caso. El supervisor lo está revisando.'
    : textosEstado[estadoUi] ?? '';
  const pasoActual = ESTADOS.indexOf(estadoUi);
  const tieneResponsable = solicitud.responsable && solicitud.responsable !== 'Sin asignar';

  return (
    <div>
      <button type="button" className="back-link" onClick={() => navigate(getBackPath())}>
        <Icon name="arrow" size={18} /> {getBackLabel()}
      </button>

      <div className="detail-head">
        <div>
          <div className="row wrap detail-etiquetas">
            <span className="code">{solicitud.codigo}</span>
            <Badge texto={estadoUi} />
            {solicitud.prioridad && <Badge texto={solicitud.prioridad} />}
          </div>
          <h1>{solicitud.titulo}</h1>
          <p className="detail-meta">
            {[
              `Registrada el ${(solicitud.fecha || formatFechaVisual(solicitud.creadoEn)).replace(',', '')}`,
              nombreConVinculo(solicitud.solicitante, solicitud.vinculoSolicitante),
              solicitud.ubicacion,
            ].filter(Boolean).join(' · ')}
          </p>
        </div>

        {puedeReabrir && (
          <Button variant="secondary" onClick={() => setModalReapertura(true)} disabled={reabriendo}>
            {reabriendo ? 'Enviando…' : 'Solicitar reapertura'}
          </Button>
        )}

        {/* Acción del rol según el estado del ciclo */}
        {isSupervisor && (() => {
          const e = solicitud.estadoApi ?? (
            solicitud.estado === 'Registrada'    ? 'REGISTRADA' :
            solicitud.estado === 'En evaluación' ? 'EN_EVALUACION' :
            solicitud.estado === 'Asignada'      ? 'ASIGNADA' :
            solicitud.estado === 'En atención'   ? 'EN_ATENCION' :
            solicitud.estado === 'Resuelta'      ? 'RESUELTA' :
            solicitud.estado === 'Cerrada'       ? 'CERRADA' : solicitud.estado
          );
          const code = solicitud.codigo || solicitud.id;
          const sinResponsable = !solicitud.responsableId || !solicitud.responsable || solicitud.responsable === 'Sin asignar';
          const estaClasificada = Boolean(
            (solicitud.categoriaId && solicitud.areaId) ||
            (solicitud.categoria && solicitud.categoria !== 'Sin categoría' && solicitud.categoria !== '—')
          );

          if (e === 'RESUELTA' || solicitud.estado === 'Resuelta') {
            return (
              <Button variant="primary" onClick={() => navigate(`/supervisor/solicitudes/${code}/cerrar`)}>
                {solicitud.reaperturaPendiente ? 'Revisar reapertura' : 'Revisar y cerrar'}
              </Button>
            );
          }

          if ((e === 'REGISTRADA' || e === 'EN_EVALUACION') && sinResponsable) {
            return (
              <div className="detail-actions">
                {estaClasificada ? (
                  <>
                    <Button variant="primary" onClick={() => navigate(`/supervisor/solicitudes/${code}/asignar`)}>
                      Asignar técnico
                    </Button>
                    <Button variant="secondary" onClick={() => navigate(`/supervisor/solicitudes/${code}/clasificar`)}>
                      Editar clasificación
                    </Button>
                  </>
                ) : (
                  <Button variant="primary" onClick={() => navigate(`/supervisor/solicitudes/${code}/clasificar`)}>
                    Clasificar solicitud
                  </Button>
                )}
              </div>
            );
          }

          // RF-016: con técnico en Asignada o En atención se puede cambiar de responsable
          if (esReasignable(solicitud)) {
            return (
              <Button variant="secondary" onClick={() => navigate(`/supervisor/solicitudes/${code}/asignar`)}>
                Reasignar técnico
              </Button>
            );
          }

          return null;
        })()}
      </div>

      {solicitud.tipoCierre === 'DUPLICADA' && (
        <p className="aviso-neutro aviso-duplicada">
          <Icon name="alert" size={16} />
          {solicitud.solicitudPrincipalCodigo ? (
            <span>
              Cerrada por ser duplicada de{' '}
              <Link to={`/solicitudes/${encodeURIComponent(solicitud.solicitudPrincipalCodigo)}`}>
                {solicitud.solicitudPrincipalCodigo}
              </Link>
            </span>
          ) : (
            <span>Cerrada por ser duplicada de otra solicitud</span>
          )}
        </p>
      )}

      {isSolicitante && solicitud.reaperturaPendiente && (
        <p className="aviso-neutro" role="status">
          Reapertura solicitada. El supervisor la está revisando.
        </p>
      )}

      <ConfirmModal
        isOpen={modalReapertura}
        title="¿Solicitar la reapertura?"
        message="El caso volverá al supervisor, que revisará tu pedido y decidirá si se reabre para seguir atendiéndolo."
        confirmText="Solicitar reapertura"
        cancelText="Cancelar"
        isDestructive={false}
        onConfirm={handleReapertura}
        onCancel={() => setModalReapertura(false)}
      />

      <div className="detail-grid">
        <main className="detail-main">
          <section className="panel info-panel descripcion-panel">
            <h2>Descripción</h2>
            <div className="description">
              <p>{solicitud.descripcion || 'Sin descripción.'}</p>
            </div>
          </section>

          <section className="panel info-panel">
            <h2>Evidencias</h2>
            {errEvi && <ErrorState message={errEvi} onRetry={() => cargarAnidados(solicitud.id)} compact />}
            {evidencias.length === 0 && !errEvi ? (
              <p className="sin-evidencias">
                <Icon name="image" size={18} />
                Sin evidencias
              </p>
            ) : (
              <EvidenciasGaleria evidencias={evidencias} solicitud={solicitud} />
            )}
          </section>

          {solicitud.solucion && (
            <section className="panel info-panel">
              <h2>Solución</h2>
              <div className="description">
                <p>{solicitud.solucion}</p>
              </div>
            </section>
          )}

          <ActividadSolicitud
            eventos={eventos}
            errores={[errHist, errSeg]}
            onReintentar={() => cargarAnidados(solicitud.id)}
          >
            {/* CERRADA es terminal: ya no se comenta */}
            {estadoApiDe(solicitud) !== 'CERRADA' && (
              <FormularioActividad
                valor={nuevoComentario}
                onChange={setNuevoComentario}
                onSubmit={handleSendComment}
                enviando={sendingComment}
                etiqueta="Escribir comentario"
                placeholder="Escribe un comentario o actualización..."
                boton={sendingComment ? 'Enviando…' : 'Comentar'}
              />
            )}
          </ActividadSolicitud>
        </main>

        <aside className="detail-side">
          <section className="panel status-panel">
            <div className="card-label">ESTADO</div>
            <p className="estado-texto">{textoEstado}</p>
            <ol className="pasos" aria-label="Progreso de la solicitud">
              {ESTADOS.map((nombre, n) => (
                <li
                  key={nombre}
                  className={n < pasoActual ? 'done' : n === pasoActual ? 'current' : ''}
                  aria-current={n === pasoActual ? 'step' : undefined}
                >
                  <span className="paso-barra" />
                  <span className="paso-nombre">{nombre}</span>
                </li>
              ))}
            </ol>
            <div className="info-grid info-grid-one">
              <PlazoSolicitud solicitud={solicitud} />
            </div>
          </section>

          <section className="panel contact-panel">
            <div className="card-label">RESPONSABLE</div>
            {tieneResponsable ? (
              <div className="contact">
                <div className="avatar staff">{getInitials(solicitud.responsable)}</div>
                <div>
                  <strong>{solicitud.responsable}</strong>
                  <span>{solicitud.rolResponsable || 'Técnico'}</span>
                </div>
              </div>
            ) : (
              <p className="muted-note">Todavía no hay un responsable asignado.</p>
            )}
          </section>

          <section className="panel info-panel datos-panel">
            <h2>Datos</h2>
            <dl className="datos-lista">
              <div><dt>Solicitante</dt><dd>{nombreConVinculo(solicitud.solicitante, solicitud.vinculoSolicitante) || '—'}</dd></div>
              <div><dt>Categoría</dt><dd>{solicitud.categoria || '—'}</dd></div>
              <div><dt>Área</dt><dd>{solicitud.area || '—'}</dd></div>
              <div><dt>Prioridad</dt><dd>{solicitud.prioridad ? <Badge texto={solicitud.prioridad} /> : 'Sin clasificar'}</dd></div>
              <div><dt>Ubicación</dt><dd>{solicitud.ubicacion || '—'}</dd></div>
            </dl>
          </section>

          {(isSolicitante || isSupervisor || isAdmin) && (
            <CalificacionServicio solicitud={solicitud} puedeCalificar={esDuenoSolicitud} />
          )}

          {esPersonal && (
            <SolicitudesSolicitantePanel
              solicitanteId={solicitud.solicitanteId}
              solicitanteNombre={solicitud.solicitante}
              solicitanteVinculo={solicitud.vinculoSolicitante}
              excluirSolicitudId={solicitud.id ?? solicitud.codigo ?? id}
              // Cualquier estado abierto (incluida Resuelta); solo decide el supervisor
              onMarcarDuplicada={isSupervisor && estadoApiDe(solicitud) !== 'CERRADA' ? setPrincipal : undefined}
            />
          )}
        </aside>
      </div>

      {principal && (
        <ModalDuplicado
          solicitud={solicitud}
          principal={principal}
          onCancelar={() => setPrincipal(null)}
          onConfirmado={() => { setPrincipal(null); cargar(); }}
        />
      )}
    </div>
  );
}
