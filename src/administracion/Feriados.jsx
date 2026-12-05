/** /admin/feriados — Calendario de feriados vigente (RF-042). */
import { useCallback, useEffect, useState } from 'react';
import './politicas.css';
import PageHead from '../components/PageHead';
import Button from '../components/Button';
import Icon from '../components/Icon';
import ConfirmModal from '../components/ConfirmModal';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import { SkeletonFilas } from '../components/Skeleton';
import { useToast } from '../components/Toast';
import { getErrorMessage } from '../services/apiClient.js';
import { consultar, crear, eliminar, MAX_NOMBRE_FERIADO } from '../services/feriados.js';
import { formatearFechaHoraLima } from '../config/vigencia';
import { mensajeBackend } from '../solicitudes/mensajeBackend';
import { fechaLarga } from '../utils/fechaLarga';

function AgregarFeriado({ feriados, onAgregado }) {
  const [fecha, setFecha] = useState('');
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const toast = useToast();

  const repetido = feriados.find((f) => f.fecha === fecha);

  const enviar = async (e) => {
    e.preventDefault();
    if (repetido) return;
    if (!fecha || !nombre.trim()) {
      setError('Indica la fecha y el nombre.');
      return;
    }
    setError('');
    setEnviando(true);
    try {
      const calendario = await crear({ feriados: [...feriados, { fecha, nombre: nombre.trim() }] });
      setFecha('');
      setNombre('');
      toast.success('Feriado agregado.');
      onAgregado(calendario);
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo agregar el feriado.'));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="panel feriados-form" onSubmit={enviar} noValidate aria-labelledby="feriado-form-titulo">
      <h2 id="feriado-form-titulo">Agregar feriado</h2>
      <div className="feriados-campos">
        <label className="field">
          <span className="field-label">Fecha *</span>
          <input type="date" value={fecha} onChange={(e) => { setFecha(e.target.value); setError(''); }} disabled={enviando} />
        </label>
        <label className="field">
          <span className="field-label">Nombre *</span>
          <input
            type="text"
            value={nombre}
            maxLength={MAX_NOMBRE_FERIADO}
            onChange={(e) => { setNombre(e.target.value); setError(''); }}
            disabled={enviando}
          />
        </label>
        <Button type="submit" disabled={enviando || Boolean(repetido)}>
          {enviando ? 'Agregando…' : 'Agregar'}
        </Button>
      </div>
      {repetido && <p className="error-text" role="alert">Esa fecha ya está en el calendario: {repetido.nombre}.</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </form>
  );
}

export default function Feriados() {
  const [calendario, setCalendario] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [porEliminar, setPorEliminar] = useState(null);
  const toast = useToast();

  const cargar = useCallback(() => {
    setCargando(true);
    setError('');
    return consultar()
      .then(setCalendario)
      .catch((e) => setError(getErrorMessage(e)))
      .finally(() => setCargando(false));
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const confirmarEliminar = async () => {
    const feriado = porEliminar;
    setPorEliminar(null);
    try {
      setCalendario(await eliminar(feriado.fecha));
      toast.success('Feriado eliminado.');
    } catch (err) {
      toast.error(mensajeBackend(err, 'No se pudo eliminar el feriado.'));
    }
  };

  let contenido;
  if (cargando) contenido = <section className="panel"><SkeletonFilas filas={5} columnas={2} /></section>;
  else if (error) contenido = <section className="panel"><ErrorState message={error} onRetry={cargar} /></section>;
  else {
    contenido = (
      <>
        <AgregarFeriado feriados={calendario.feriados} onAgregado={setCalendario} />
        <section className="panel feriados-panel">
          {calendario.version != null && (
            <p className="muted-note feriados-version">
              Versión {calendario.version}
              {calendario.vigenteDesde && ` · Vigente desde ${formatearFechaHoraLima(new Date(calendario.vigenteDesde))}`}
            </p>
          )}
          {calendario.feriados.length === 0 ? (
            <EmptyState title="No hay feriados registrados" compact />
          ) : (
            <ul className="feriados-lista" aria-label="Feriados">
              {calendario.feriados.map((f) => (
                <li key={f.fecha}>
                  <div>
                    <strong>{f.nombre}</strong>
                    <time dateTime={f.fecha}>{fechaLarga(f.fecha)}</time>
                  </div>
                  <button
                    type="button"
                    className="icon-button feriados-eliminar"
                    aria-label={`Eliminar ${f.nombre}, ${fechaLarga(f.fecha)}`}
                    onClick={() => setPorEliminar(f)}
                  >
                    <Icon name="close" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </>
    );
  }

  return (
    <div>
      <PageHead title="Feriados" text="Los días de esta lista no cuentan como hábiles al calcular plazos." />
      {contenido}
      <ConfirmModal
        isOpen={Boolean(porEliminar)}
        title="¿Eliminar el feriado?"
        message={porEliminar ? `Se quitará "${porEliminar.nombre}" (${fechaLarga(porEliminar.fecha)}) del calendario.` : ''}
        confirmText="Eliminar"
        onConfirm={confirmarEliminar}
        onCancel={() => setPorEliminar(null)}
      />
    </div>
  );
}
