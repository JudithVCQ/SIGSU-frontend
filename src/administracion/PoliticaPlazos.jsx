/** /admin/politicas — Política de plazos vigente y creación de versiones nuevas (RF-042). */
import { useCallback, useEffect, useState } from 'react';
import './politicas.css';
import PageHead from '../components/PageHead';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import { SkeletonFilas } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { getErrorMessage } from '../services/apiClient.js';
import { ESTADO_API_TO_UI } from '../services/mappers.js';
import { consultar, crear } from '../services/politicas.js';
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

function FormularioVersion({ politica, tabla, onCancelar, onGuardada }) {
  const [horario, setHorario] = useState(() => Object.fromEntries(CAMPOS_HORARIO.map((c) => [c, politica[c]])));
  const [horas, setHoras] = useState(() => Object.fromEntries(
    Object.entries(tabla.valores).map(([k, v]) => [k, String(v)]),
  ));
  const [errores, setErrores] = useState({ horario: '', horas: {} });
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  const enviar = async (e) => {
    e.preventDefault();
    const revision = validarPolitica({ horario, horas });
    setErrores(revision);
    if (!esValida(revision)) return;
    setEnviando(true);
    try {
      await crear({
        ...horario,
        plazos: politica.plazos.map((p) => ({
          prioridadId: p.prioridadId,
          ...(p.categoriaId != null && { categoriaId: p.categoriaId }),
          estado: p.estado,
          horasHabiles: Number(horas[claveCelda(claveFila(p), p.estado)]),
        })),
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
