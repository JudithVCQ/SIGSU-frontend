/** /admin/politicas — Política de plazos vigente y creación de versiones nuevas (RF-042). */
import { useCallback, useEffect, useRef, useState } from 'react';
import './politicas.css';
import PageHead from '../components/PageHead';
import Button from '../components/Button';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import { SkeletonFilas } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { getErrorMessage } from '../services/apiClient.js';
import { ESTADO_API_TO_UI } from '../services/mappers.js';
import { consultar, crear, categoriasDisponibles } from '../services/politicas.js';
import { formatearFechaHoraLima } from '../config/vigencia';
import { mensajeBackend } from '../solicitudes/mensajeBackend';
import { validarPolitica, esValida, CAMPOS_HORARIO } from './validarPolitica';

const ORDEN_ESTADOS = ['REGISTRADA', 'EN_EVALUACION', 'ASIGNADA', 'EN_ATENCION', 'RESUELTA', 'CERRADA'];
const nombreEstado = (e) => ESTADO_API_TO_UI[e] ?? e;

const claveFila = (p) => `${p.prioridadId}|${p.categoriaId ?? ''}`;
const claveCelda = (fila, estado) => `${fila}|${estado}`;

/** Filas (prioridad y categoría) y columnas (estado) con las combinaciones de la versión. */
function armarTabla(plazos) {
  const filas = new Map();
  const valores = {};
  plazos.forEach((p) => {
    const clave = claveFila(p);
    if (!filas.has(clave)) {
      filas.set(clave, {
        clave,
        prioridad: p.prioridadNombre || `Prioridad ${p.prioridadId}`,
        categoria: p.categoriaId == null ? 'Todas las categorías' : p.categoriaNombre || `Categoría ${p.categoriaId}`,
      });
    }
    valores[claveCelda(clave, p.estado)] = p.horasHabiles;
  });
  const estados = ORDEN_ESTADOS.filter((e) => plazos.some((p) => p.estado === e));
  return { filas: [...filas.values()], estados, valores };
}

function TablaPlazos({ tabla, celda }) {
  return (
    <div className="politica-tabla" role="region" tabIndex={0} aria-label="Horas hábiles por prioridad y estado">
      <table>
        <thead>
          <tr>
            <th scope="col">Prioridad</th>
            {tabla.estados.map((e) => <th scope="col" key={e}>{nombreEstado(e)}</th>)}
          </tr>
        </thead>
        <tbody>
          {tabla.filas.map((f) => (
            <tr key={f.clave}>
              <th scope="row">
                {f.prioridad}
                <small>{f.categoria}</small>
              </th>
              {tabla.estados.map((e) => (
                <td key={e}>{celda(f, e, claveCelda(f.clave, e))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Prioridades de la política general (sin categoría), en el orden en que llegan. */
function prioridadesGenerales(plazos) {
  const vistas = new Map();
  plazos.filter((p) => p.categoriaId == null).forEach((p) => {
    if (!vistas.has(p.prioridadId)) {
      vistas.set(p.prioridadId, { id: p.prioridadId, nombre: p.prioridadNombre || `Prioridad ${p.prioridadId}` });
    }
  });
  return [...vistas.values()];
}

const claveEspecifica = (bloque, prioridadId, estado) => `cat${bloque}|${prioridadId}|${estado}`;

/** Política específica de una categoría: categoría y horas para cada prioridad y estado. */
function BloqueCategoria({
  bloque, indice, categorias, usadas, prioridades, estados, horasError, errorCategoria, enviando, onCambiar, onQuitar,
}) {
  const idSelect = `politica-categoria-${bloque.clave}`;
  const nombre = categorias.find((c) => String(c.id) === bloque.categoriaId)?.nombre;
  const titulo = `Política específica ${indice + 1}${nombre ? `: ${nombre}` : ''}`;
  const etiqueta = nombre || `categoría sin elegir (${indice + 1})`;
  const opciones = categorias.filter((c) => String(c.id) === bloque.categoriaId || !usadas.has(String(c.id)));
  const cambiarHora = (clave, valor) => onCambiar({ ...bloque, horas: { ...bloque.horas, [clave]: valor } });

  return (
    <fieldset className="politica-categoria" disabled={enviando}>
      <legend>{titulo}</legend>
      <div className="politica-categoria-cabecera">
        <div className={`field${errorCategoria ? ' field-error' : ''}`}>
          <label className="field-label" htmlFor={idSelect}>Categoría *</label>
          <span className="select-wrap">
            <select
              id={idSelect}
              value={bloque.categoriaId}
              aria-invalid={Boolean(errorCategoria)}
              onChange={(e) => onCambiar({ ...bloque, categoriaId: e.target.value })}
            >
              <option value="">Elige una categoría</option>
              {opciones.map((c) => <option key={c.id} value={String(c.id)}>{c.nombre}</option>)}
            </select>
            <Icon name="down" size={16} />
          </span>
          {errorCategoria && <span className="error-text" role="alert">{errorCategoria}</span>}
        </div>
        <button type="button" className="btn btn-ghost" onClick={onQuitar} aria-label={`Quitar la ${titulo.toLowerCase()}`}>
          <Icon name="close" size={18} />
          <span>Quitar</span>
        </button>
      </div>
      <div className="politica-tabla" role="region" tabIndex={0} aria-label={`Horas hábiles de ${etiqueta}`}>
        <table>
          <thead>
            <tr>
              <th scope="col">Prioridad</th>
              {estados.map((e) => <th scope="col" key={e}>{nombreEstado(e)}</th>)}
            </tr>
          </thead>
          <tbody>
            {prioridades.map((p) => (
              <tr key={p.id}>
                <th scope="row">{p.nombre}</th>
                {estados.map((e) => {
                  const clave = claveEspecifica(bloque.clave, p.id, e);
                  return (
                    <td key={e}>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        className="politica-input"
                        aria-label={`${p.nombre}, ${etiqueta}, ${nombreEstado(e)}`}
                        aria-invalid={Boolean(horasError[clave])}
                        value={bloque.horas[clave] ?? ''}
                        onChange={(ev) => cambiarHora(clave, ev.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}

function FormularioVersion({ politica, tabla, onCancelar, onGuardada }) {
  const [horario, setHorario] = useState(() => Object.fromEntries(CAMPOS_HORARIO.map((c) => [c, politica[c]])));
  const [horas, setHoras] = useState(() => Object.fromEntries(
    Object.entries(tabla.valores).map(([k, v]) => [k, String(v)]),
  ));
  // Políticas específicas nuevas por categoría (RF-042)
  const [especificas, setEspecificas] = useState([]);
  const siguienteBloque = useRef(1);
  const [categorias, setCategorias] = useState({ lista: [], cargando: true, error: '' });
  const [errores, setErrores] = useState({ horario: '', horas: {}, categorias: {} });
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  const prioridades = prioridadesGenerales(politica.plazos);
  const estados = tabla.estados;

  const cargarCategorias = useCallback(() => {
    setCategorias((c) => ({ ...c, cargando: true, error: '' }));
    categoriasDisponibles()
      .then((lista) => setCategorias({ lista, cargando: false, error: '' }))
      .catch((e) => setCategorias({ lista: [], cargando: false, error: getErrorMessage(e) }));
  }, []);
  useEffect(() => { cargarCategorias(); }, [cargarCategorias]);

  // Una categoría con política (ya vigente o en otro bloque) no se ofrece de nuevo
  const conPolitica = new Set(politica.plazos.filter((p) => p.categoriaId != null).map((p) => String(p.categoriaId)));
  const usadasPor = (clave) => new Set([
    ...conPolitica,
    ...especificas.filter((b) => b.clave !== clave && b.categoriaId).map((b) => b.categoriaId),
  ]);
  const libres = categorias.lista.filter((c) => !usadasPor(null).has(String(c.id)));

  // Arranca con las horas de la política general, para ajustar solo lo que cambia
  const agregarBloque = () => {
    const clave = siguienteBloque.current++;
    const inicial = {};
    prioridades.forEach((p) => estados.forEach((e) => {
      const general = tabla.valores[claveCelda(claveFila({ prioridadId: p.id }), e)];
      inicial[claveEspecifica(clave, p.id, e)] = general != null ? String(general) : '';
    }));
    setEspecificas((lista) => [...lista, { clave, categoriaId: '', horas: inicial }]);
  };
  const cambiarBloque = (bloque) => setEspecificas((lista) => lista.map((b) => (b.clave === bloque.clave ? bloque : b)));
  const quitarBloque = (clave) => setEspecificas((lista) => lista.filter((b) => b.clave !== clave));

  const enviar = async (e) => {
    e.preventDefault();
    const todasLasHoras = Object.assign({}, horas, ...especificas.map((b) => b.horas));
    const revision = validarPolitica({ horario, horas: todasLasHoras });
    const sinCategoria = Object.fromEntries(
      especificas.filter((b) => !b.categoriaId).map((b) => [b.clave, 'Elige la categoría.']),
    );
    setErrores({ ...revision, categorias: sinCategoria });
    if (!esValida(revision) || Object.keys(sinCategoria).length > 0) return;
    setEnviando(true);
    try {
      await crear({
        ...horario,
        plazos: [
          ...politica.plazos.map((p) => ({
            prioridadId: p.prioridadId,
            ...(p.categoriaId != null && { categoriaId: p.categoriaId }),
            estado: p.estado,
            horasHabiles: Number(horas[claveCelda(claveFila(p), p.estado)]),
          })),
          ...especificas.flatMap((b) => prioridades.flatMap((p) => estados.map((estado) => ({
            prioridadId: p.id,
            categoriaId: Number(b.categoriaId),
            estado,
            horasHabiles: Number(b.horas[claveEspecifica(b.clave, p.id, estado)]),
          })))),
        ],
      });
      toast.success('Nueva versión de la política guardada.');
      onGuardada();
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo guardar la política.'));
      setEnviando(false);
    }
  };

  const campoHora = (campo, etiqueta) => (
    <label className="field">
      <span className="field-label">{etiqueta}</span>
      <input
        type="time"
        value={horario[campo]}
        onChange={(e) => setHorario((h) => ({ ...h, [campo]: e.target.value }))}
        disabled={enviando}
      />
    </label>
  );

  return (
    <form className="panel politica-form" onSubmit={enviar} noValidate aria-labelledby="politica-form-titulo">
      <h2 id="politica-form-titulo">Nueva versión</h2>
      <div className="politica-horario">
        {campoHora('inicioManana', 'Inicio de la mañana')}
        {campoHora('finManana', 'Fin de la mañana')}
        {campoHora('inicioTarde', 'Inicio de la tarde')}
        {campoHora('finTarde', 'Fin de la tarde')}
      </div>
      {errores.horario && <p className="error-text" role="alert">{errores.horario}</p>}

      <h3>Horas hábiles</h3>
      <TablaPlazos
        tabla={tabla}
        celda={(fila, estado, clave) => (clave in horas ? (
          <input
            type="number"
            min="1"
            step="1"
            className="politica-input"
            aria-label={`${fila.prioridad}, ${fila.categoria}, ${nombreEstado(estado)}`}
            aria-invalid={Boolean(errores.horas[clave])}
            value={horas[clave]}
            onChange={(e) => setHoras((h) => ({ ...h, [clave]: e.target.value }))}
            disabled={enviando}
          />
        ) : '—')}
      />

      <section className="politica-especificas" aria-labelledby="politica-especificas-titulo">
        <h3 id="politica-especificas-titulo">Políticas por categoría</h3>
        <p className="muted-note">
          Una categoría con política propia usa estas horas en lugar de las generales. Indica las horas
          de cada prioridad y estado.
        </p>
        {especificas.map((b, i) => (
          <BloqueCategoria
            key={b.clave}
            bloque={b}
            indice={i}
            categorias={categorias.lista}
            usadas={usadasPor(b.clave)}
            prioridades={prioridades}
            estados={estados}
            horasError={errores.horas}
            errorCategoria={errores.categorias[b.clave]}
            enviando={enviando}
            onCambiar={cambiarBloque}
            onQuitar={() => quitarBloque(b.clave)}
          />
        ))}
        {categorias.cargando ? (
          <SkeletonFilas filas={1} columnas={2} />
        ) : categorias.error ? (
          <ErrorState message={`No pudimos cargar las categorías: ${categorias.error}`} onRetry={cargarCategorias} compact />
        ) : (
          <div className="politica-especificas-agregar">
            <Button
              variant="secondary"
              icon="plus"
              onClick={agregarBloque}
              disabled={enviando || libres.length === 0 || prioridades.length === 0}
            >
              Agregar política por categoría
            </Button>
            {libres.length === 0 && (
              <small className="muted-note">Todas las categorías activas ya tienen una política propia.</small>
            )}
          </div>
        )}
      </section>

      {Object.keys(errores.horas).length > 0 && (
        <p className="error-text" role="alert">Cada plazo debe ser un número entero de 1 o más.</p>
      )}

      <div className="politica-acciones">
        <Button variant="secondary" onClick={onCancelar} disabled={enviando}>Cancelar</Button>
        <Button type="submit" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar versión'}</Button>
      </div>
      <p className="muted-note politica-nota">Se crea una versión nueva; la anterior queda registrada</p>
    </form>
  );
}

export default function PoliticaPlazos() {
  const [politica, setPolitica] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState(false);

  const cargar = useCallback(() => {
    setCargando(true);
    setError('');
    return consultar()
      .then(setPolitica)
      .catch((e) => setError(getErrorMessage(e)))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const tabla = politica ? armarTabla(politica.plazos) : null;

  let contenido;
  if (cargando) contenido = <section className="panel"><SkeletonFilas filas={4} columnas={5} /></section>;
  else if (error) contenido = <section className="panel"><ErrorState message={error} onRetry={cargar} /></section>;
  else if (!politica) {
    contenido = <section className="panel"><EmptyState icon="clock" title="Aún no hay una política registrada" /></section>;
  } else if (editando) {
    contenido = (
      <FormularioVersion
        politica={politica}
        tabla={tabla}
        onCancelar={() => setEditando(false)}
        onGuardada={() => { setEditando(false); cargar(); }}
      />
    );
  } else {
    contenido = (
      <section className="panel politica-vigente">
        <dl className="politica-datos">
          <div><dt>Versión</dt><dd>{politica.version}</dd></div>
          <div><dt>Vigente desde</dt><dd>{formatearFechaHoraLima(new Date(politica.vigenteDesde || NaN)) || '—'}</dd></div>
          <div><dt>Administrador</dt><dd>{politica.administradorNombre || '—'}</dd></div>
          <div><dt>Mañana</dt><dd>{politica.inicioManana} – {politica.finManana}</dd></div>
          <div><dt>Tarde</dt><dd>{politica.inicioTarde} – {politica.finTarde}</dd></div>
        </dl>
        <h2>Horas hábiles</h2>
        <TablaPlazos tabla={tabla} celda={(_, __, clave) => (clave in tabla.valores ? `${tabla.valores[clave]} h` : '—')} />
      </section>
    );
  }

  return (
    <div>
      <PageHead
        title="Política de plazos"
        text="Horario hábil y horas de atención por prioridad y estado."
        action={politica && !editando && !cargando
          ? <Button icon="plus" onClick={() => setEditando(true)}>Nueva versión</Button>
          : null}
      />
      {contenido}
    </div>
  );
}
