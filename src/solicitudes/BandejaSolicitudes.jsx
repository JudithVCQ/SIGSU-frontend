import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { getSolicitudesMock } from '../mocks/solicitudes';
import { solicitudVencida } from '../utils/plazoSolicitud';
import { getSolicitudes } from '../services/solicitudes.js';
import { getCategorias, getPrioridades } from '../services/catalogos.js';
import { getTecnicos } from '../services/usuarios.js';
import { ESTADOS, ROLES } from '../config/constants';
import PageHead from '../components/PageHead';
import FormSelect from '../components/FormSelect';
import RequestTable from '../components/RequestTable';
import Icon from '../components/Icon';
import Pagination, { usePaginacion } from '../components/Pagination';
import { SkeletonFilas } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import VistaRapidaChip from '../components/VistaRapidaChip';
import { buscarVista, paramsDeVista } from '../routes/vistasRapidas';
import { esReasignable } from '../utils/reasignacion';
import './solicitudes.css';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

// Filtro por responsable: '' = todos, SIN_ASIGNAR o un técnico (id; en mocks, nombre)
const SIN_ASIGNAR = 'sin';
const TECNICOS_MOCK = ['Diego Morales', 'Laura Díaz', 'Carlos Peña'].map((nombre) => ({ id: nombre, nombre }));
const sinTecnico = (r) => !r.responsable || r.responsable === 'Sin asignar';

export default function BandejaSolicitudes() {
  const navigate = useNavigate();
  // Vista rápida (?vista=) elegida desde el sidebar
  const [searchParams, setSearchParams] = useSearchParams();
  const vista = buscarVista(ROLES.SUPERVISOR, searchParams.get('vista'));
  const quitarVista = () => setSearchParams((p) => {
    const n = new URLSearchParams(p);
    n.delete('vista');
    return n;
  });

  const [items,       setItems]       = useState([]);
  const [categorias,  setCategorias]  = useState([]);
  const [prioridades, setPrioridades] = useState([]);
  const [loading,     setLoading]     = useState(!USE_MOCKS);
  const [error,       setError]       = useState('');

  const [query,          setQuery]          = useState('');
  const [estadoFilter,   setEstadoFilter]   = useState('');
  const [categoriaId,    setCategoriaId]    = useState('');
  const [prioridadId,    setPrioridadId]    = useState('');
  const [responsable,    setResponsable]    = useState('');
  const [tecnicos,       setTecnicos]       = useState(USE_MOCKS ? TECNICOS_MOCK : []);
  const [errorTecnicos,  setErrorTecnicos]  = useState(false);
  // "Solo vencidas" solo disponible en modo mocks (backend no tiene ese filtro)
  const [soloVencidas,   setSoloVencidas]   = useState(false);

  const cargar = useCallback(() => {
    if (USE_MOCKS) {
      setItems(getSolicitudesMock());
      return;
    }
    setLoading(true);
    setError('');
    Promise.all([getSolicitudes(paramsDeVista(vista)), getCategorias(), getPrioridades()])
      .then(([sols, cats, prios]) => {
        setItems(sols);
        setCategorias(cats);
        setPrioridades(prios);
      })
      .catch(() => setError('No pudimos cargar las solicitudes. Revisa tu conexión e inténtalo de nuevo.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista?.id]);

  useEffect(() => { cargar(); }, [cargar]);

  // Los técnicos solo alimentan el filtro: si fallan, la lista sigue funcionando
  useEffect(() => {
    if (USE_MOCKS) return;
    getTecnicos()
      .then(setTecnicos)
      .catch(() => setErrorTecnicos(true));
  }, []);

  // Recargar al cambiar filtros en modo real (enviamos filtros al servidor)
  useEffect(() => {
    if (USE_MOCKS || loading) return;
    setLoading(true);
    const params = { ...paramsDeVista(vista) };
    if (estadoFilter) {
      // Convertir etiqueta UI → enum backend
      const mapUI = {
        'Registrada': 'REGISTRADA', 'En evaluación': 'EN_EVALUACION',
        'Asignada': 'ASIGNADA', 'En atención': 'EN_ATENCION',
        'Resuelta': 'RESUELTA', 'Cerrada': 'CERRADA',
      };
      params.estado = mapUI[estadoFilter] ?? estadoFilter;
    }
    if (query.trim())  params.texto       = query.trim();
    if (categoriaId)   params.categoriaId = categoriaId;
    if (prioridadId)   params.prioridadId = prioridadId;
    if (responsable === SIN_ASIGNAR) params.sinAsignar = true;
    else if (responsable)            params.responsableId = responsable;

    getSolicitudes(params)
      .then(sols => { setItems(sols); setPage(0); })
      .catch(() => setError('No pudimos aplicar los filtros. Inténtalo de nuevo.'))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estadoFilter, categoriaId, prioridadId, responsable]);

  // Filtro local para texto en modo real, y todos los filtros en modo mocks
  const filtradosBase = USE_MOCKS
    ? items.filter(r => {
        const matchEstado    = !estadoFilter || r.estado === estadoFilter;
        const matchCategoria = !categoriaId  || r.categoria === categoriaId;
        const matchPrioridad = !prioridadId  || r.prioridad === prioridadId;
        const matchVencida   = !soloVencidas || solicitudVencida(r);
        const matchResponsable = !responsable
          || (responsable === SIN_ASIGNAR ? sinTecnico(r) : r.responsable === responsable);
        const target = `${r.codigo} ${r.titulo} ${r.categoria} ${r.descripcion || ''}`.toLowerCase();
        const matchQuery = !query.trim() || target.includes(query.trim().toLowerCase());
        return matchEstado && matchCategoria && matchPrioridad && matchVencida && matchResponsable && matchQuery;
      })
    : query.trim()
      ? items.filter(r => `${r.codigo} ${r.titulo} ${r.descripcion}`.toLowerCase().includes(query.trim().toLowerCase()))
      : items;
  const filtered = vista ? filtradosBase.filter(vista.filtro) : filtradosBase;

  // Paginación (10 por página); vuelve a la primera al cambiar la vista rápida
  const { pagina: page, setPagina: setPage, items: paged } = usePaginacion(filtered, vista?.id ?? '');

  // Una acción principal según el estado; el resto, en el menú "⋯"
  const getAcciones = (r) => {
    const code = r.codigo || r.id;
    const e = r.estadoApi ?? (
      r.estado === 'Registrada'    ? 'REGISTRADA' :
      r.estado === 'En evaluación' ? 'EN_EVALUACION' :
      r.estado === 'Asignada'      ? 'ASIGNADA' :
      r.estado === 'En atención'   ? 'EN_ATENCION' :
      r.estado === 'Resuelta'      ? 'RESUELTA' :
      r.estado === 'Cerrada'       ? 'CERRADA' : r.estado
    );
    const sinResponsable = !r.responsableId || !r.responsable || r.responsable === 'Sin asignar';
    const estaClasificada = Boolean(
      (r.categoriaId && r.areaId) ||
      (r.categoria && r.categoria !== 'Sin categoría' && r.categoria !== '—')
    );

    // "Ver detalle" no va aquí: cada fila ya tiene su ícono del ojo
    if (e === 'RESUELTA' || r.estado === 'Resuelta') {
      return {
        principal: {
          // Con una reapertura pendiente, primero se decide (impide cerrar)
          label: r.reaperturaPendiente ? 'Revisar reapertura' : 'Cerrar',
          onClick: () => navigate(`/supervisor/solicitudes/${code}/cerrar`),
        },
      };
    }
    if ((e === 'REGISTRADA' || e === 'EN_EVALUACION') && sinResponsable) {
      if (estaClasificada) {
        return {
          principal: { label: 'Asignar', onClick: () => navigate(`/supervisor/solicitudes/${code}/asignar`) },
          menu: [
            { label: 'Editar clasificación', onClick: () => navigate(`/supervisor/solicitudes/${code}/clasificar`) },
          ],
        };
      }
      return {
        principal: { label: 'Clasificar', onClick: () => navigate(`/supervisor/solicitudes/${code}/clasificar`) },
      };
    }
    // RF-016: cambiar de técnico sin cambiar el estado ni los plazos
    if (esReasignable(r)) {
      return {
        principal: { label: 'Reasignar técnico', onClick: () => navigate(`/supervisor/solicitudes/${code}/asignar`) },
      };
    }
    return { principal: null };
  };

  return (
    <div>
      <PageHead title="Solicitudes" text="Consulta, filtra y gestiona todas las solicitudes de servicio." />

      <section className="panel table-panel">
        <div className="filters filters-supervisor">
          <label className="search-field">
            <Icon name="search" size={18} />
            <input
              placeholder="Buscar por código o descripción"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(0); }}
            />
          </label>

          <FormSelect
            label="Estado"
            value={estadoFilter}
            onChange={(v) => { setEstadoFilter(v); setPage(0); }}
            options={ESTADOS}
            placeholder="Todos los estados"
          />

          {/* Categoría: en mocks usa texto, en real usa id */}
          {USE_MOCKS ? (
            <FormSelect
              label="Categoría"
              value={categoriaId}
              onChange={(v) => { setCategoriaId(v); setPage(0); }}
              options={['Mantenimiento', 'Soporte informático', 'Infraestructura', 'Trámites']}
              placeholder="Todas las categorías"
            />
          ) : (
            <label className="field">
              <span className="field-label">Categoría</span>
              <span className="select-wrap">
                <select aria-label="Categoría" value={categoriaId} onChange={(e) => { setCategoriaId(e.target.value); setPage(0); }}>
                  <option value="">Todas las categorías</option>
                  {categorias.map(c => <option key={c.id} value={String(c.id)}>{c.nombre}</option>)}
                </select>
                <Icon name="down" size={16} />
              </span>
            </label>
          )}

          {/* Prioridad */}
          {USE_MOCKS ? (
            <FormSelect
              label="Prioridad"
              value={prioridadId}
              onChange={(v) => { setPrioridadId(v); setPage(0); }}
              options={['Alta', 'Media', 'Baja']}
              placeholder="Todas las prioridades"
            />
          ) : (
            <label className="field">
              <span className="field-label">Prioridad</span>
              <span className="select-wrap">
                <select aria-label="Prioridad" value={prioridadId} onChange={(e) => { setPrioridadId(e.target.value); setPage(0); }}>
                  <option value="">Todas las prioridades</option>
                  {prioridades.map(p => <option key={p.id} value={String(p.id)}>{p.nombre}</option>)}
                </select>
                <Icon name="down" size={16} />
              </span>
            </label>
          )}

          <FormSelect
            label="Responsable"
            value={responsable}
            onChange={(v) => { setResponsable(v); setPage(0); }}
            options={[{ id: SIN_ASIGNAR, nombre: 'Sin asignar' }, ...tecnicos]}
            placeholder="Todos los responsables"
            nota={errorTecnicos ? 'No se pudieron cargar los técnicos.' : undefined}
          />

          {/* "Solo vencidas": solo visible en modo mocks (backend no soporta este filtro) */}
          {USE_MOCKS && (
            <label className={`filter-vencidas ${soloVencidas ? 'active' : ''}`}>
              <input type="checkbox" checked={soloVencidas} onChange={e => setSoloVencidas(e.target.checked)} />
              <span>Solo vencidas</span>
            </label>
          )}
        </div>

        {vista && <VistaRapidaChip etiqueta={vista.label} onQuitar={quitarVista} />}
        <div className="tabla-encabezado">
          <div className="results-label">
            {filtered.length} {filtered.length === 1 ? 'solicitud' : 'solicitudes'} · Ordenadas por más recientes
          </div>
          <Pagination pagina={page} total={filtered.length} onChange={setPage} posicion="arriba" />
        </div>

        {loading ? (
          <SkeletonFilas filas={6} columnas={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={cargar} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="search"
            title={items.length === 0 ? 'Aún no hay solicitudes' : 'No hay solicitudes con estos filtros'}
            text={items.length === 0
              ? 'Cuando la comunidad registre solicitudes, aparecerán aquí.'
              : 'Prueba con otra búsqueda o ajusta los filtros.'}
          />
        ) : (
          <RequestTable
            requests={paged}
            onOpen={(code) => navigate(`/solicitudes/${code}`)}
            getAcciones={getAcciones}
            mostrarVencidas
          />
        )}

        <Pagination pagina={page} total={filtered.length} onChange={setPage} posicion="abajo" />
      </section>
    </div>
  );
}
