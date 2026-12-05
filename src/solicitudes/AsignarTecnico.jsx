import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSolicitudesMock, SOLICITUDES_MOCK } from '../mocks/solicitudes';
import {
  getSolicitudes,
  getSolicitudAny,
  asignarTecnico,
  cambiarEstado,
} from '../services/solicitudes.js';
import { getTecnicos } from '../services/usuarios.js';
import { etiquetaEstado } from '../services/mappers.js';
import { getAreas } from '../services/catalogos.js';
import { getDashboard } from '../services/dashboard.js';
import { getErrorMessage } from '../services/apiClient.js';
import { mensajeBackend } from './mensajeBackend';
import { faltaAvanzarA } from '../utils/cambioEstado';
import { estadoApiDe } from '../routes/vistasRapidas';
import { avisarCambioSolicitudes } from '../services/eventosSolicitudes.js';
import PageHead from '../components/PageHead';
import Button from '../components/Button';
import Badge from '../components/Badge';
import { tarjetaClicable } from '../components/tarjetaClicable';
import AccionesFila from '../components/AccionesFila';
import Icon from '../components/Icon';
import Pagination, { usePaginacion } from '../components/Pagination';
import { SkeletonFilas, SkeletonDetalle } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../components/Toast';
import { esReasignable, esResponsableActual } from '../utils/reasignacion';
import './solicitudes.css';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

export default function AsignarTecnico() {
  const { id }     = useParams();
  const navigate   = useNavigate();

  // Estados de datos
  const [solicitud,        setSolicitud]        = useState(null);
  const [sinAsignarList,   setSinAsignarList]   = useState([]);
  const [tecnicos,         setTecnicos]         = useState([]);
  const [cargasMap,        setCargasMap]        = useState({}); // { [tecnicoId]: number }
  const [selectedTecnicoId,setSelectedTecnicoId]= useState('');

  // Estados de UI
  const [loading,         setLoading]         = useState(true);
  const [loadingTecnicos, setLoadingTecnicos] = useState(false);
  const [submitting,      setSubmitting]      = useState(false);
  const [errGeneral,      setErrGeneral]      = useState('');
  const [errCarga,        setErrCarga]        = useState('');
  const [modalOpen,       setModalOpen]       = useState(false);
  const [successInfo,     setSuccessInfo]     = useState(null);
  // Reasignación (RF-016): se decide al cargar, para que no cambie tras asignar por primera vez
  const [reasignacion,    setReasignacion]    = useState(false);
  const toast = useToast();
  const enCurso = useRef(false);
  // Guarda el resultado y avisa: éxito (se cierra solo) o, si el estado no cambió, error
  const mostrarResultado = (info) => {
    setSuccessInfo(info);
    avisarCambioSolicitudes(); // los contadores del menú se recargan
    if (info.aviso) toast.error(info.aviso);
    else toast.success(info.message);
  };
  // Técnicos de otras áreas: se cargan a pedido si el área no tiene técnicos
  const [otrasAreas,      setOtrasAreas]      = useState(false);
  const [areasMap,        setAreasMap]        = useState({}); // { [areaId]: nombre }
  const [errOtrasAreas,   setErrOtrasAreas]   = useState('');

  // Cargar datos según si hay :id o si es bandeja general /supervisor/asignacion
  const cargar = useCallback(() => {
    setLoading(true);
    setErrGeneral('');
    setErrCarga('');
    setSuccessInfo(null);
    setSelectedTecnicoId('');

    if (USE_MOCKS) {
      if (id) {
        const s = getSolicitudesMock().find((x) => x.codigo === id || String(x.id) === String(id));
        setSolicitud(s || null);
        setReasignacion(esReasignable(s));
        if (!s) setErrCarga('No encontramos la solicitud que buscas.');
      } else {
        const unassigned = getSolicitudesMock().filter(
          (x) => !x.responsable || x.responsable === 'Sin asignar'
        );
        setSinAsignarList(unassigned);
      }
      setLoading(false);
      return;
    }

    if (id) {
      // Flujo con solicitud específica
      getSolicitudAny(id)
        .then((sol) => {
          setSolicitud(sol);
          setReasignacion(esReasignable(sol));
        })
        .catch(() => {
          setErrCarga('No pudimos cargar la solicitud. Revisa tu conexión e inténtalo de nuevo.');
        })
        .finally(() => setLoading(false));
    } else {
      // Flujo bandeja general: GET /api/solicitudes?sinAsignar=true
      getSolicitudes({ sinAsignar: true })
        .then((list) => {
          setSinAsignarList(list);
        })
        .catch(() => {
          setErrCarga('No pudimos cargar las solicitudes sin asignar. Revisa tu conexión e inténtalo de nuevo.');
        })
        .finally(() => setLoading(false));
    }
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  // Cargar técnicos y cargas cuando se tenga una solicitud seleccionada
  useEffect(() => {
    if (!solicitud) return;
    setOtrasAreas(false);
    setErrOtrasAreas('');

    // Regla RN-004: Debe tener área y categoría antes de buscar técnicos.
    // Una reasignación ya pasó por ahí: sin área conocida, se listan todos los técnicos.
    const faltaClasificacion = !solicitud.areaId || !solicitud.categoriaId;
    if (faltaClasificacion && !esReasignable(solicitud)) {
      setTecnicos([]);
      return;
    }

    setLoadingTecnicos(true);

    if (USE_MOCKS) {
      // Mock técnicos
      setTecnicos([
        { id: 101, nombre: 'Diego Morales', correo: 'diego.morales@universidad.edu', areaId: solicitud.areaId || 1 },
        { id: 102, nombre: 'Laura Díaz',    correo: 'laura.diaz@universidad.edu',    areaId: solicitud.areaId || 1 },
        { id: 103, nombre: 'Carlos Peña',   correo: 'carlos.pena@universidad.edu',   areaId: solicitud.areaId || 2 },
      ]);
      setCargasMap({ 101: 3, 102: 1, 103: 2 });
      setLoadingTecnicos(false);
      return;
    }

    // Modo real: Cargar técnicos del área y dashboard para cargas de trabajo
    Promise.allSettled([
      getTecnicos(solicitud.areaId),
      getDashboard(),
    ])
      .then(([resTecs, resDash]) => {
        if (resTecs.status === 'fulfilled') {
          setTecnicos(resTecs.value || []);
        } else {
          setTecnicos([]);
        }

        // Mapear carga de técnicos desde dashboard.porResponsable
        if (resDash.status === 'fulfilled' && resDash.value?.porResponsable) {
          const map = {};
          resDash.value.porResponsable.forEach((item) => {
            if (item.id) map[item.id] = item.total;
            if (item.nombre) map[item.nombre] = item.total;
          });
          setCargasMap(map);
        }
      })
      .finally(() => setLoadingTecnicos(false));
  }, [solicitud]);

  // Sin técnicos en el área: carga todos los técnicos activos (sin areaId) con su área
  const verTecnicosOtrasAreas = async () => {
    setLoadingTecnicos(true);
    setErrOtrasAreas('');
    setSelectedTecnicoId('');
    try {
      let todos;
      let areas;
      if (USE_MOCKS) {
        todos = [
          { id: 101, nombre: 'Diego Morales', correo: 'diego.morales@universidad.edu', areaId: 1, activo: true },
          { id: 102, nombre: 'Laura Díaz',    correo: 'laura.diaz@universidad.edu',    areaId: 2, activo: true },
          { id: 103, nombre: 'Carlos Peña',   correo: 'carlos.pena@universidad.edu',   areaId: 2, activo: true },
        ];
        areas = [
          { id: 1, nombre: 'Tecnologías de la Información' },
          { id: 2, nombre: 'Servicios Generales y Mantenimiento' },
        ];
      } else {
        // El catálogo de áreas solo sirve para mostrar el nombre: si falla, no bloquea
        [todos, areas] = await Promise.all([getTecnicos(), getAreas().catch(() => [])]);
      }
      setAreasMap(Object.fromEntries((areas || []).map((a) => [String(a.id), a.nombre])));
      setTecnicos((todos || []).filter((t) => t.activo !== false));
      setOtrasAreas(true);
    } catch (err) {
      setErrOtrasAreas(`No pudimos cargar los técnicos de otras áreas: ${getErrorMessage(err)}`);
    } finally {
      setLoadingTecnicos(false);
    }
  };

  const nombreArea = (areaId) =>
    (areaId != null && areasMap[String(areaId)]) || 'Sin área asignada';

  // Manejo de confirmación de asignación
  const handleConfirmAsignar = async () => {
    setModalOpen(false);
    if (!selectedTecnicoId || !solicitud) return;
    // Una sola asignación a la vez (un doble clic no repite las llamadas)
    if (enCurso.current) return;
    enCurso.current = true;
    try {
      await asignarOReasignar();
    } finally {
      enCurso.current = false;
    }
  };

  const asignarOReasignar = async () => {
    const tecnicoObj = tecnicos.find((t) => String(t.id) === String(selectedTecnicoId));
    setSubmitting(true);
    setErrGeneral('');

    // RF-016: reasignar solo cambia el responsable; el estado y los plazos no cambian,
    // así que aquí nunca se llama a PUT /estado
    if (reasignacion) {
      const nombre = tecnicoObj?.nombre || 'el técnico seleccionado';
      const message = `Técnico reasignado. Ahora el responsable es ${nombre}.`;
      if (USE_MOCKS) {
        const target = SOLICITUDES_MOCK.find((s) => s.codigo === (solicitud.codigo || id));
        const cambio = { responsable: tecnicoObj?.nombre, responsableId: tecnicoObj?.id ?? null };
        if (target) Object.assign(target, cambio);
        setSolicitud((prev) => ({ ...prev, ...cambio }));
        mostrarResultado({ message, estado: solicitud.estado, tecnicoNombre: tecnicoObj?.nombre });
        setSubmitting(false);
        return;
      }
      try {
        await asignarTecnico(solicitud.id, Number(selectedTecnicoId));
        // Se vuelve a pedir la solicitud para mostrar el responsable y el estado reales
        const actual = await getSolicitudAny(solicitud.id).catch(() => null);
        if (actual) setSolicitud(actual);
        mostrarResultado({
          message,
          estado: actual?.estado ?? solicitud.estado,
          tecnicoNombre: actual?.responsable && actual.responsable !== 'Sin asignar' ? actual.responsable : tecnicoObj?.nombre,
        });
      } catch (err) {
        setErrGeneral(mensajeBackend(err, 'No se pudo reasignar el técnico.'));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (USE_MOCKS) {
      const target = SOLICITUDES_MOCK.find((s) => s.codigo === (solicitud.codigo || id));
      if (target) {
        target.responsable = tecnicoObj?.nombre || 'Técnico asignado';
        target.responsableId = tecnicoObj?.id ?? null;
        target.estado = 'Asignada';
        target.estadoApi = 'ASIGNADA';
      }
      setSolicitud((prev) => ({
        ...prev,
        responsable: tecnicoObj?.nombre || 'Técnico asignado',
        estado: 'Asignada',
      }));
      mostrarResultado({
        message: `Solicitud asignada exitosamente a ${tecnicoObj?.nombre || 'el técnico seleccionado'}.`,
        estado: 'Asignada',
        tecnicoNombre: tecnicoObj?.nombre,
      });
      setSubmitting(false);
      return;
    }

    try {
      // 1. Invocar POST /api/solicitudes/{solicitudId}/asignaciones {tecnicoId}
      await asignarTecnico(solicitud.id, Number(selectedTecnicoId));

      // 2. Volver a pedir la solicitud para conocer el estado real
      let actual = null;
      let aviso = '';
      try {
        actual = await getSolicitudAny(solicitud.id);
      } catch (errGet) {
        aviso = `Técnico asignado, pero no se pudo consultar el estado actual: ${mensajeBackend(errGet)}`;
      }

      // 3. Solo si sigue antes de ASIGNADA, intentar PUT /estado (si ya está en ASIGNADA o
      //    más adelante no se llama: duplicaría la entrada del historial). Si falla, se
      //    informa el error del backend y se muestra el estado REAL (nunca "Asignada" por defecto).
      if (actual && faltaAvanzarA(estadoApiDe(actual), 'ASIGNADA')) {
        try {
          actual = await cambiarEstado(solicitud.id, 'ASIGNADA', {
            observacion: `Técnico asignado: ${tecnicoObj?.nombre || selectedTecnicoId}`,
          });
        } catch (errEstado) {
          aviso = `Técnico asignado, pero no se pudo actualizar el estado: ${mensajeBackend(errEstado)}`;
        }
      }

      if (actual) setSolicitud(actual);
      mostrarResultado({
        message: `Técnico asignado con éxito a la solicitud ${solicitud.codigo}.`,
        estado: actual?.estado ?? 'Desconocido',
        tecnicoNombre: tecnicoObj?.nombre || 'Técnico',
        aviso,
      });
    } catch (err) {
      setErrGeneral(getErrorMessage(err, 'No se pudo completar la asignación del técnico.'));
    } finally {
      setSubmitting(false);
    }
  };

  // Al reasignar solo se excluye al responsable actual, por id (no por nombre ni por área),
  // tanto en la lista del área como en la de todas las áreas. Los mocks no traen
  // responsableId: allí se reconoce por nombre.
  const esActual = (t) => esResponsableActual(solicitud, t)
    || (USE_MOCKS && solicitud?.responsableId == null && t.nombre === solicitud?.responsable);
  const opcionesTecnicos = reasignacion ? tecnicos.filter((t) => !esActual(t)) : tecnicos;
  const selectedTecnico = opcionesTecnicos.find((t) => String(t.id) === String(selectedTecnicoId));

  // Paginación de la bandeja de solicitudes sin asignar (10 por página)
  const { pagina, setPagina, items: sinAsignarPagina } = usePaginacion(sinAsignarList);

  // RENDER 1: Vista general /supervisor/asignacion (sin :id)
  if (!id) {
    return (
      <div>
        <PageHead
          title="Asignación de solicitudes"
          text="Gestiona las solicitudes pendientes de técnico y distribuye la carga operativa."
        />

        {errGeneral && (
          <div className="message error" role="alert" style={{ marginBottom: '16px' }}>
            <Icon name="alert" />
            <div><strong>{errGeneral}</strong></div>
          </div>
        )}

        <section className="panel table-panel">
          <div className="panel-head">
            <div>
              <h2>Solicitudes sin asignar</h2>
              <p>Esperando derivación a un técnico especialista</p>
            </div>
          </div>

          {loading ? (
            <SkeletonFilas filas={5} columnas={6} />
          ) : errCarga ? (
            <ErrorState message={errCarga} onRetry={cargar} />
          ) : sinAsignarList.length === 0 ? (
            <EmptyState
              icon="check"
              title="No hay solicitudes pendientes de asignación"
              text="Todas las solicitudes activas ya cuentan con un técnico responsable."
              action={
                <Button variant="secondary" onClick={() => navigate('/supervisor/solicitudes')}>
                  Ir a todas las solicitudes
                </Button>
              }
            />
          ) : (
            <>
            <div className="tabla-encabezado">
              <div className="results-label">
                {sinAsignarList.length} {sinAsignarList.length === 1 ? 'solicitud' : 'solicitudes'} por asignar
              </div>
              <Pagination pagina={pagina} total={sinAsignarList.length} onChange={setPagina} posicion="arriba" />
            </div>
            <div className="desktop-table" role="region" tabIndex={0} aria-label="Tabla de solicitudes por asignar">
              <table className="req-table">
                <thead>
                  <tr>
                    <th>Solicitud</th>
                    <th className="col-secundaria">Categoría</th>
                    <th className="col-secundaria">Área</th>
                    <th>Prioridad</th>
                    <th>Estado</th>
                    <th style={{ textAlign: 'right' }}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {sinAsignarPagina.map((r) => {
                    const faltaClasificar = !r.areaId || !r.categoriaId;
                    return (
                      <tr key={r.codigo || r.id}>
                        <td>
                          <div className="request-link static">
                            <strong>{r.codigo}</strong>
                            <span>{r.titulo}</span>
                          </div>
                        </td>
                        <td className="col-secundaria">{r.categoria || <small className="muted-note">Sin categoría</small>}</td>
                        <td className="col-secundaria">{r.area || <small className="muted-note">Sin área</small>}</td>
                        <td>{r.prioridad ? <Badge texto={r.prioridad} /> : '—'}</td>
                        <td><Badge texto={r.estado} /></td>
                        <td className="act">
                          <AccionesFila
                            codigo={r.codigo || r.id}
                            principal={{
                              label: faltaClasificar ? 'Clasificar primero' : 'Asignar técnico',
                              onClick: () => navigate(`/supervisor/solicitudes/${r.codigo || r.id}/${faltaClasificar ? 'clasificar' : 'asignar'}`),
                            }}
                            onVer={() => navigate(`/solicitudes/${r.codigo || r.id}`)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mobile-cards">
              {sinAsignarPagina.map((r) => {
                const faltaClasificar = !r.areaId || !r.categoriaId;
                const destino = `/supervisor/solicitudes/${r.codigo || r.id}/${faltaClasificar ? 'clasificar' : 'asignar'}`;
                return (
                  <article
                    className="request-card request-card-clicable"
                    key={r.codigo || r.id}
                    {...tarjetaClicable(() => navigate(destino))}
                  >
                    <div className="request-card-head">
                      <div><strong>{r.codigo}</strong></div>
                      <Badge texto={r.estado} />
                    </div>
                    <h3>{r.titulo}</h3>
                    <div className="request-meta">
                      <div><small>Categoría</small><span>{r.categoria || 'Sin categoría'}</span></div>
                      <div><small>Prioridad</small>{r.prioridad ? <Badge texto={r.prioridad} /> : <span>—</span>}</div>
                    </div>
                    <Button variant={faltaClasificar ? 'secondary' : 'primary'} full onClick={() => navigate(destino)}>
                      {faltaClasificar ? 'Clasificar primero' : 'Asignar técnico'}
                    </Button>
                  </article>
                );
              })}
            </div>
            <Pagination pagina={pagina} total={sinAsignarList.length} onChange={setPagina} posicion="abajo" />
            </>
          )}
        </section>
      </div>
    );
  }

  // RENDER 2: Flujo directo con :id (/supervisor/solicitudes/:id/asignar)
  if (loading) {
    return (
      <div className="narrow-page">
        <SkeletonDetalle />
      </div>
    );
  }

  if (errCarga && !solicitud) {
    return (
      <div className="narrow-page">
        <ErrorState message={errCarga} onRetry={cargar} />
        <Button variant="secondary" onClick={() => navigate('/supervisor/solicitudes')}>Volver a solicitudes</Button>
      </div>
    );
  }

  // Una reasignación ya está clasificada: no se bloquea por RN-004
  const faltaClasificacion = !reasignacion && (!solicitud?.areaId || !solicitud?.categoriaId);
  const responsableActual = solicitud?.responsable && solicitud.responsable !== 'Sin asignar'
    ? solicitud.responsable
    : 'el responsable actual';

  return (
    <div className="narrow-page">
      <button
        type="button"
        className="back-link"
        onClick={() => navigate('/supervisor/solicitudes')}
      >
        <Icon name="arrow" size={18} /> Volver a solicitudes
      </button>

      <PageHead
        title={reasignacion ? 'Reasignar técnico' : 'Asignar técnico responsable'}
        text={reasignacion
          ? 'Elige al nuevo técnico responsable. El estado y los plazos de la solicitud no cambian.'
          : 'Deriva la orden de trabajo al personal técnico idóneo para su atención.'}
      />

      {/* Resumen de la solicitud */}
      <section className="panel info-panel resumen-solicitud" style={{ marginBottom: '24px' }}>
        <div className="row wrap">
          <span className="code">{solicitud?.codigo}</span>
          <Badge texto={solicitud?.estado} />
          {solicitud?.prioridad && <Badge texto={solicitud?.prioridad} />}
        </div>

        <h2>{solicitud?.titulo}</h2>
        <div className="info-grid">
          <div><small>Categoría</small><span>{solicitud?.categoria || '—'}</span></div>
          <div><small>Área técnica</small><span>{solicitud?.area || '—'}</span></div>
          <div><small>Ubicación</small><span>{solicitud?.ubicacion || '—'}</span></div>
          <div><small>Responsable actual</small><span>{solicitud?.responsable || 'Sin asignar'}</span></div>
        </div>
      </section>

      {/* Error de operación */}
      {errGeneral && (
        <div className="message error" role="alert" style={{ marginBottom: '20px' }}>
          <Icon name="alert" />
          <div><strong>{reasignacion ? 'Error en la reasignación' : 'Error en la asignación'}</strong><p>{errGeneral}</p></div>
        </div>
      )}

      {/* Resultado tras asignar: el aviso va en un toast; aquí quedan el estado y los siguientes pasos */}
      {successInfo && (
        <section className="panel" style={{ padding: '20px', marginBottom: '20px' }}>
          <div>
            <p style={{ margin: 0 }}>
              Estado actual: <strong>{etiquetaEstado(successInfo.estado)}</strong> · Responsable: <strong>{successInfo.tecnicoNombre}</strong>
            </p>
            <div style={{ marginTop: '12px', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Button onClick={() => navigate(`/solicitudes/${solicitud?.codigo}`)}>
                Ver detalle de solicitud
              </Button>
              {reasignacion ? (
                <Button variant="secondary" onClick={() => navigate('/supervisor/solicitudes')}>
                  Ir a solicitudes
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => navigate('/supervisor/asignacion')}>
                  Ir a pendientes de asignación
                </Button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* BLOQUEO POR REGLA RN-004: Falta clasificar */}
      {!successInfo && faltaClasificacion && (
        <div className="message error" role="alert" style={{ padding: '20px' }}>
          <Icon name="alert" size={24} />
          <div>
            <strong style={{ fontSize: '15px' }}>Asignación bloqueada</strong>
            <p style={{ margin: '6px 0 16px 0', lineHeight: 1.5 }}>
              Para poder asignar un técnico, la solicitud debe contar previamente con una <strong>categoría</strong> y un <strong>área responsable</strong> definidas.
            </p>
            <Button
              variant="primary"
              onClick={() => navigate(`/supervisor/solicitudes/${solicitud?.codigo || solicitud?.id}/clasificar`)}
            >
              Clasificar solicitud ahora
            </Button>
          </div>
        </div>
      )}

      {/* Formulario de selección de técnico (solo si cumple RN-004) */}
      {!successInfo && !faltaClasificacion && (
        <section className="panel" style={{ padding: '24px' }}>
          <div className="panel-head" style={{ marginBottom: '16px' }}>
            <div>
              <h2 style={{ fontSize: '16px', margin: 0 }}>
                {otrasAreas || !solicitud.area
                  ? 'Técnicos activos de todas las áreas'
                  : `Técnicos disponibles en ${solicitud.area}`}
              </h2>
              <p style={{ fontSize: '12px', color: 'var(--muted)', margin: '4px 0 0 0' }}>
                {otrasAreas
                  ? `El área de la solicitud (${solicitud.area}) no tiene técnicos activos. Se indica el área de cada técnico.`
                  : reasignacion
                    ? `Se excluye a ${responsableActual}, que es el responsable actual.`
                    : 'Selecciona al técnico que asumirá la orden de trabajo.'}
              </p>
            </div>
          </div>

          {errOtrasAreas && (
            <div className="message error" role="alert" style={{ marginBottom: '12px' }}>
              <Icon name="alert" />
              <div><p style={{ margin: 0 }}>{errOtrasAreas}</p></div>
            </div>
          )}

          {loadingTecnicos ? (
            <SkeletonFilas filas={3} columnas={2} />
          ) : opcionesTecnicos.length === 0 ? (
            <div className="tecnicos-vacio">
            <EmptyState
              icon="users"
              title={otrasAreas
                ? `No hay ${reasignacion ? 'otros ' : ''}técnicos activos en ninguna área`
                : `No se encontraron ${reasignacion ? 'otros ' : ''}técnicos activos en esta área`}
              text={otrasAreas
                ? 'Pide al administrador que registre o active técnicos.'
                : 'Puedes ver los técnicos de otras áreas o pedir al administrador que revise los usuarios del área.'}
              action={otrasAreas ? null : (
                <Button variant="secondary" onClick={verTecnicosOtrasAreas}>
                  Ver técnicos de otras áreas
                </Button>
              )}
              compact
            />
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '10px', marginTop: '14px' }}>
              {opcionesTecnicos.map((t) => {
                const carga = cargasMap[t.id] ?? cargasMap[t.nombre] ?? 0;
                const isSelected = String(t.id) === String(selectedTecnicoId);

                return (
                  <label
                    key={t.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 16px',
                      borderRadius: '8px',
                      border: `2px solid ${isSelected ? 'var(--verde)' : 'var(--borde)'}`,
                      background: isSelected ? 'var(--verde-suave)' : '#ffffff',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <input
                        type="radio"
                        name="tecnicoId"
                        value={String(t.id)}
                        checked={isSelected}
                        onChange={() => setSelectedTecnicoId(String(t.id))}
                      />
                      <div>
                        <strong style={{ display: 'block', fontSize: '14px', color: 'var(--carbon)' }}>
                          {t.nombre}
                        </strong>
                        <small style={{ color: 'var(--muted)' }}>{t.correo}</small>
                        {otrasAreas && (
                          <small style={{ display: 'block', color: 'var(--muted)' }}>
                            Área: {nombreArea(t.areaId)}
                          </small>
                        )}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span
                        className="badge"
                        style={{
                          background: carga > 4 ? 'var(--peligro-fondo)' : '#EAECEB',
                          color: carga > 4 ? '#8B2C2C' : 'var(--carbon)',
                          fontSize: '13px',
                        }}
                      >
                        {carga} {carga === 1 ? 'orden activa' : 'órdenes activas'}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          )}

          <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <Button
              variant="secondary"
              onClick={() => navigate('/supervisor/solicitudes')}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={opcionesTecnicos.length === 0 || !selectedTecnico || submitting}
              onClick={() => setModalOpen(true)}
            >
              {reasignacion
                ? (submitting ? 'Reasignando…' : 'Reasignar técnico')
                : (submitting ? 'Asignando…' : 'Asignar técnico')}
            </Button>
          </div>
        </section>
      )}

      {/* Modal de confirmación */}
      <ConfirmModal
        isOpen={modalOpen}
        title={reasignacion ? '¿Confirmar la reasignación?' : '¿Confirmar asignación técnica?'}
        message={reasignacion
          ? `La solicitud ${solicitud?.codigo} pasará de ${responsableActual} a ${selectedTecnico?.nombre}. El estado (${solicitud?.estado}) y los plazos no cambian.`
          : `¿Deseas asignar la solicitud ${solicitud?.codigo} a ${selectedTecnico?.nombre}? El técnico recibirá la orden en su bandeja de asignaciones.`}
        confirmText={reasignacion ? 'Confirmar reasignación' : 'Confirmar asignación'}
        cancelText="Volver"
        isDestructive={false}
        icon="users"
        onConfirm={handleConfirmAsignar}
        onCancel={() => setModalOpen(false)}
      />
    </div>
  );
}
