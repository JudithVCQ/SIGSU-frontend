import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getSolicitudesMock, SUPERVISOR_KPIS, CARGA_POR_CATEGORIA } from '../mocks/solicitudes';
import { aFechaInput, obtenerFechaRegistro } from '../config/vigencia';
import { solicitudVencida } from '../utils/plazoSolicitud';
import { CATEGORIAS, PRIORIDADES } from '../config/constants';
import { getCategorias, getPrioridades } from '../services/catalogos.js';
import { saludoSegunHora } from '../config/saludo';
import { getDashboard } from '../services/dashboard.js';
import { getSolicitudes } from '../services/solicitudes.js';
import { getResumenCalificaciones } from '../services/calificaciones.js';
import PageHead from '../components/PageHead';
import Button from '../components/Button';
import KpiCard from '../components/KpiCard';
import RequestTable from '../components/RequestTable';
import Icon from '../components/Icon';
import { SkeletonFilas, SkeletonKpis } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import FormSelect from '../components/FormSelect';
import { formatPromedio, textoPromedioCalificacion, describirParticipacion } from '../utils/formatoCalificacion';
import './dashboard.css';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

const FILTROS_VACIOS = { desde: '', hasta: '', categoriaId: '', prioridadId: '' };

const ESTADOS_PENDIENTES = ['Pendiente', 'Registrada', 'En evaluación'];
const ESTADOS_ATENDIDOS  = ['Resuelta', 'Cerrada'];

/**
 * Modo mocks: aplica los filtros del dashboard sobre la lista simulada.
 * Fechas por día de registro (YYYY-MM-DD, inclusive); categoría y prioridad por nombre.
 */
function filtrarSolicitudesMock(lista, { desde, hasta, categoriaId, prioridadId }) {
  return lista.filter((s) => {
    const dia = aFechaInput(obtenerFechaRegistro(s));
    if (desde && (!dia || dia < desde)) return false;
    if (hasta && (!dia || dia > hasta)) return false;
    if (categoriaId && s.categoria !== categoriaId) return false;
    if (prioridadId && s.prioridad !== prioridadId) return false;
    return true;
  });
}

/** Modo mocks: indicadores calculados a partir de una lista filtrada. */
function indicadoresDesdeLista(lista) {
  const atendidas = lista.filter((s) => ESTADOS_ATENDIDOS.includes(s.estado)).length;
  const porCat = new Map();
  lista
    .filter((s) => !ESTADOS_ATENDIDOS.includes(s.estado) && s.categoria)
    .forEach((s) => porCat.set(s.categoria, (porCat.get(s.categoria) ?? 0) + 1));
  return {
    kpis: {
      total:      lista.length,
      pendientes: lista.filter((s) => ESTADOS_PENDIENTES.includes(s.estado)).length,
      atendidas,
      vencidas:   lista.filter((s) => solicitudVencida(s)).length,
      porcentajeResuelto: lista.length ? Math.round((atendidas / lista.length) * 100) : 0,
      tiempoPromedioAtencionHoras: 4,
    },
    porCategoria: [...porCat].map(([nombre, total]) => ({ nombre, total })),
  };
}

export default function SupervisorDashboard() {
  const navigate  = useNavigate();
  const { user }  = useAuth();

  const [kpis,       setKpis]       = useState(null);
  const [items,      setItems]      = useState([]);
  const [loading,    setLoading]    = useState(!USE_MOCKS);
  const [error,      setError]      = useState('');
  const [cargaCat,   setCargaCat]   = useState([]);

  // En mocks la calificación se carga aparte, para que un fallo no afecte al resto del dashboard.
  // Con la API llega dentro de GET /api/dashboard (con los mismos filtros).
  const [resumenMock, setResumenMock] = useState(null);
  const [loadingMock, setLoadingMock] = useState(USE_MOCKS);
  const [errorMock,   setErrorMock]   = useState('');

  const cargarCalificaciones = useCallback(async () => {
    setLoadingMock(true);
    setErrorMock('');
    try {
      setResumenMock(await getResumenCalificaciones());
    } catch {
      setErrorMock('No pudimos cargar las calificaciones. Inténtalo de nuevo.');
    } finally {
      setLoadingMock(false);
    }
  }, []);

  useEffect(() => {
    if (USE_MOCKS) cargarCalificaciones();
  }, [cargarCalificaciones]);

  const firstName = user?.nombre ? user.nombre.split(' ')[0] : 'Ana';

  // Filtros de indicadores (GET /api/dashboard: desde, hasta, categoriaId, prioridadId)
  const [filtros,     setFiltros]     = useState(FILTROS_VACIOS);
  const [categorias,  setCategorias]  = useState(USE_MOCKS ? CATEGORIAS : []);
  const [prioridades, setPrioridades] = useState(USE_MOCKS ? PRIORIDADES : []);
  const [errorCatalogos, setErrorCatalogos] = useState(false);
  const hayFiltros    = Object.values(filtros).some(Boolean);
  const rangoInvalido = Boolean(filtros.desde && filtros.hasta && filtros.desde > filtros.hasta);
  const cambiarFiltro = (campo) => (valor) => setFiltros((f) => ({ ...f, [campo]: valor }));

  useEffect(() => {
    if (USE_MOCKS) return;
    Promise.all([getCategorias(), getPrioridades()])
      .then(([cats, prios]) => {
        setCategorias(cats);
        setPrioridades(prios);
      })
      .catch(() => setErrorCatalogos(true));
  }, []);

  const cargar = useCallback(() => {
    if (rangoInvalido) return;

    if (USE_MOCKS) {
      const all = getSolicitudesMock();
      setItems(all);
      if (hayFiltros) {
        const { kpis: k, porCategoria } = indicadoresDesdeLista(filtrarSolicitudesMock(all, filtros));
        setKpis(k);
        setCargaCat(porCategoria);
        return;
      }
      const vencidasCount = all.filter(s => solicitudVencida(s)).length;
      setKpis({
        total:      Number(SUPERVISOR_KPIS.totales),
        pendientes: all.filter(s => s.estado === 'Pendiente' || s.estado === 'Registrada' || s.estado === 'En evaluación').length,
        atendidas:  all.filter(s => s.estado === 'Resuelta'  || s.estado === 'Cerrada').length,
        vencidas:   vencidasCount,
        porcentajeResuelto: 89,
        tiempoPromedioAtencionHoras: 4,
      });
      setCargaCat(CARGA_POR_CATEGORIA.map(c => ({ nombre: c.categoria, total: c.cantidad })));
      return;
    }

    setLoading(true);
    setError('');
    Promise.all([
      getDashboard(filtros),
      getSolicitudes(),
    ])
      .then(([dash, sols]) => {
        setKpis(dash);
        setItems(sols.slice(0, 20)); // Dashboard muestra las recientes
        setCargaCat(dash.porCategoria ?? []);
      })
      .catch(() => setError('No pudimos cargar los indicadores. Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => setLoading(false));
  }, [filtros, hayFiltros, rangoInvalido]);

  useEffect(() => { cargar(); }, [cargar]);

  const maxCat = cargaCat.length ? Math.max(...cargaCat.map(c => c.total), 1) : 1;

  const resumenCal = USE_MOCKS ? resumenMock : kpis?.calificaciones ?? null;
  const loadingCal = USE_MOCKS ? loadingMock : loading;
  const errorCal   = USE_MOCKS
    ? errorMock
    : error ? 'No pudimos cargar las calificaciones. Inténtalo de nuevo.' : '';
  const reintentarCal = USE_MOCKS ? cargarCalificaciones : cargar;
  // Sin los campos en la respuesta, la calificación se oculta en lugar de mostrar ceros
  const mostrarCalificacion = loadingCal || Boolean(errorCal) || resumenCal != null;
  const participacion = USE_MOCKS
    ? describirParticipacion(resumenCal?.total ?? 0, kpis?.atendidas)
    : describirParticipacion(resumenCal?.calificadas, resumenCal?.atendidas);

  return (
    <div>
      <PageHead
        eyebrow={new Date().toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}
        title={`${saludoSegunHora()}, ${firstName}`}
        text="Este es el estado general de los servicios universitarios."
      />

      <section className="panel dashboard-filtros" aria-labelledby="dashboard-filtros-titulo">
        <h2 id="dashboard-filtros-titulo" className="sr-only">Filtros de indicadores</h2>
        <label className={`field${rangoInvalido ? ' field-error' : ''}`}>
          <span className="field-label">Desde</span>
          <input
            type="date"
            value={filtros.desde}
            max={filtros.hasta || undefined}
            aria-invalid={rangoInvalido}
            onChange={(e) => cambiarFiltro('desde')(e.target.value)}
          />
        </label>
        <label className={`field${rangoInvalido ? ' field-error' : ''}`}>
          <span className="field-label">Hasta</span>
          <input
            type="date"
            value={filtros.hasta}
            min={filtros.desde || undefined}
            aria-invalid={rangoInvalido}
            onChange={(e) => cambiarFiltro('hasta')(e.target.value)}
          />
        </label>
        <FormSelect
          label="Categoría"
          value={filtros.categoriaId}
          onChange={cambiarFiltro('categoriaId')}
          options={categorias}
          placeholder="Todas las categorías"
          nota={errorCatalogos ? 'No se pudieron cargar las categorías.' : undefined}
        />
        <FormSelect
          label="Prioridad"
          value={filtros.prioridadId}
          onChange={cambiarFiltro('prioridadId')}
          options={prioridades}
          placeholder="Todas las prioridades"
          nota={errorCatalogos ? 'No se pudieron cargar las prioridades.' : undefined}
        />
        <Button variant="ghost" onClick={() => setFiltros(FILTROS_VACIOS)} disabled={!hayFiltros}>
          Limpiar filtros
        </Button>
        {rangoInvalido && (
          <p className="error-text dashboard-filtros-error" role="alert">
            <Icon name="alert" size={14} />
            La fecha «Desde» no puede ser posterior a «Hasta».
          </p>
        )}
      </section>

      {error && !loading && (
        <section className="panel" style={{ marginBottom: '24px' }}>
          <ErrorState message={error} onRetry={cargar} />
        </section>
      )}

      {loading ? (
        <SkeletonKpis
          cantidad={mostrarCalificacion ? 5 : 4}
          className={`kpi-supervisor${mostrarCalificacion ? ' kpi-cinco' : ''}`}
        />
      ) : !error && (
      <div className={`kpi-grid kpi-supervisor${mostrarCalificacion ? ' kpi-cinco' : ''}`}>
        <KpiCard number={String(kpis?.total ?? 0)}      label="Solicitudes totales" />
        <KpiCard number={String(kpis?.atendidas ?? 0)}  label="Atendidas" tone="dark" />
        <KpiCard number={`${kpis?.porcentajeResuelto ?? 0}%`} label="Porcentaje resuelto" tone="gold" />
        <KpiCard number={String(kpis?.vencidas ?? 0)}   label="Vencidas"             change="Superan plazo de atención" tone="danger" icon="alert" />
        {mostrarCalificacion && (
          <KpiCard
            number={loadingCal ? '…' : errorCal ? '—' : textoPromedioCalificacion(resumenCal)}
            label="Calificación promedio"
            change={
              errorCal ? 'No se pudo cargar'
                : loadingCal ? ''
                : `Participación: ${participacion}`
            }
            icon="check"
          />
        )}
      </div>
      )}

      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Solicitudes recientes</h2>
              <p>Últimas actualizaciones del sistema</p>
            </div>
            <Button variant="ghost" onClick={() => navigate('/supervisor/solicitudes')}>
              Ver todas <Icon name="chevron" size={16} />
            </Button>
          </div>
          {loading ? (
            <SkeletonFilas filas={3} columnas={4} />
          ) : error ? (
            <ErrorState message="No pudimos cargar las solicitudes." onRetry={cargar} compact />
          ) : items.length === 0 ? (
            <EmptyState title="Aún no hay solicitudes" text="Cuando se registren, las más recientes aparecerán aquí." compact />
          ) : (
            <RequestTable
              compact
              requests={items}
              onOpen={(code) => navigate(`/solicitudes/${code}`)}
            />
          )}
        </section>

        <aside className="panel workload">
          <div className="panel-head">
            <div>
              <h2>Carga por categoría</h2>
              <p>Solicitudes activas</p>
            </div>
          </div>
          {loading ? (
            <SkeletonFilas filas={4} columnas={2} />
          ) : error ? (
            <ErrorState message="No pudimos cargar la carga por categoría." onRetry={cargar} compact />
          ) : cargaCat.length === 0 ? (
            <EmptyState title="Sin datos por categoría" text="Aún no hay solicitudes activas para mostrar." compact />
          ) : (
            cargaCat.map((item) => (
              <div className="work-row" key={item.nombre ?? item.categoria}>
                <div>
                  <span title={item.nombre ?? item.categoria}>{item.nombre ?? item.categoria}</span>
                  <b>{item.total ?? item.cantidad}</b>
                </div>
                <div className="bar">
                  <i style={{ width: `${Math.round(((item.total ?? item.cantidad) / maxCat) * 100)}%` }} />
                </div>
              </div>
            ))
          )}
        </aside>
      </div>

      {mostrarCalificacion && (
        <section className="panel workload calificacion-tecnicos" aria-labelledby="cal-tecnicos-titulo">
          <div className="panel-head">
            <div>
              <h2 id="cal-tecnicos-titulo">Calificación por técnico</h2>
              <p>Promedio de las calificaciones de los solicitantes (1 a 5)</p>
            </div>
          </div>
          {loadingCal ? (
            <SkeletonFilas filas={3} columnas={2} />
          ) : errorCal ? (
            <ErrorState message={errorCal} onRetry={reintentarCal} compact />
          ) : !resumenCal?.porTecnico?.length ? (
            <EmptyState icon="check" title="Aún no hay calificaciones" text="Aparecerán cuando los solicitantes califiquen la atención." compact />
          ) : (
            resumenCal.porTecnico.map((t) => (
              <div className="work-row" key={t.responsable}>
                <div>
                  <span title={t.responsable}>{t.responsable}</span>
                  <b>
                    {formatPromedio(t.promedio)} / 5 · {t.total} {t.total === 1 ? 'calificación' : 'calificaciones'}
                  </b>
                </div>
                <div className="bar">
                  <i style={{ width: `${Math.round((t.promedio / 5) * 100)}%` }} />
                </div>
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}
