/**
 * Campana de notificaciones de la barra superior (RN-020).
 * Panel desplegable en escritorio y hoja a pantalla completa en móvil. La lista se
 * actualiza al abrir el panel y cada 60 s, solo con la pestaña visible.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import './notificaciones.css';
import Icon from './Icon';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import { SkeletonFilas } from './Skeleton';
import { useToast } from './Toast';
import { useTrampaFoco } from '../hooks/useTrampaFoco';
import { listar, marcarLeida } from '../services/notificaciones.js';
import { getSolicitudByCodigo } from '../mocks/solicitudes';
import { formatearFechaHoraLima } from '../config/vigencia';
import { fechaRelativa } from '../utils/fechaRelativa';
import { ROLES } from '../config/constants';

const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';
export const INTERVALO_MS = 60000;

/**
 * Destino de una notificación. En modo API el detalle ya redirige al técnico
 * responsable a su pantalla de atención; los mocks no traen responsableId, así
 * que se decide aquí por nombre.
 */
export function rutaDeNotificacion(notificacion, usuario) {
  const codigo = notificacion?.solicitudCodigo;
  if (!codigo) return null;
  const esResponsableMock = USE_MOCKS
    && usuario?.rol === ROLES.TECNICO
    && getSolicitudByCodigo(codigo)?.responsable === usuario.nombre;
  const base = esResponsableMock ? '/tecnico/atencion' : '/solicitudes';
  return `${base}/${encodeURIComponent(codigo)}`;
}

export default function CampanaNotificaciones({ usuario }) {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const panelRef = useRef(null);
  const vigente = useRef(true);
  const navigate = useNavigate();
  const toast = useToast();
  const rol = usuario?.rol;

  const cargar = useCallback(() => listar(rol)
    .then((datos) => {
      if (!vigente.current) return;
      setLista(datos);
      setError(false);
    })
    // Un fallo al refrescar no borra lo que ya se mostraba
    .catch(() => { if (vigente.current) setError(true); }), [rol]);

  useEffect(() => {
    vigente.current = true;
    cargar();
    const temporizador = setInterval(() => {
      if (document.visibilityState === 'visible') cargar();
    }, INTERVALO_MS);
    return () => {
      vigente.current = false;
      clearInterval(temporizador);
    };
  }, [cargar]);

  const cerrar = useCallback(() => setAbierto(false), []);
  useTrampaFoco(panelRef, abierto, cerrar);

  const alternar = () => {
    if (!abierto) cargar();
    setAbierto(!abierto);
  };

  const noLeidas = (lista ?? []).filter((n) => !n.leida);
  const marcarEnLista = (id, leida) =>
    setLista((actual) => actual?.map((n) => (n.id === id ? { ...n, leida } : n)) ?? actual);

  const abrir = (notificacion) => {
    if (!notificacion.leida) {
      marcarEnLista(notificacion.id, true);
      marcarLeida(notificacion.id).catch(() => {
        marcarEnLista(notificacion.id, false);
        toast.error('No se pudo marcar la notificación como leída.');
      });
    }
    const ruta = rutaDeNotificacion(notificacion, usuario);
    if (ruta) {
      cerrar();
      navigate(ruta);
    }
  };

  // Una por una: el contrato no tiene un endpoint para marcarlas todas
  const marcarTodas = async () => {
    setMarcandoTodas(true);
    let fallos = 0;
    for (const n of noLeidas) {
      try {
        await marcarLeida(n.id);
        marcarEnLista(n.id, true);
      } catch {
        fallos += 1;
      }
    }
    if (fallos > 0) toast.error('No se pudieron marcar todas como leídas. Inténtalo de nuevo.');
    setMarcandoTodas(false);
  };

  const total = noLeidas.length;

  let contenido;
  if (lista === null && error) {
    contenido = <ErrorState compact message="No pudimos cargar tus notificaciones." onRetry={cargar} />;
  } else if (lista === null) {
    contenido = <SkeletonFilas filas={4} columnas={1} />;
  } else if (lista.length === 0) {
    contenido = <EmptyState compact icon="bell" title="No tienes notificaciones" />;
  } else {
    contenido = (
      <ul className="notif-lista">
        {lista.map((n) => (
          <li key={n.id}>
            <button type="button" className={`notif-item${n.leida ? '' : ' sin-leer'}`} onClick={() => abrir(n)}>
              <span className="notif-punto" aria-hidden="true" />
              <span className="notif-datos">
                {!n.leida && <span className="sr-only">Sin leer: </span>}
                <span className="notif-mensaje">{n.mensaje}</span>
                <span className="notif-meta">
                  {n.solicitudCodigo && <span className="notif-codigo">{n.solicitudCodigo}</span>}
                  <time dateTime={n.creadoEn || undefined} title={formatearFechaHoraLima(new Date(n.creadoEn))}>
                    {fechaRelativa(n.creadoEn)}
                  </time>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="notif">
      <button
        type="button"
        className="icon-button notif-campana"
        aria-label={`Notificaciones, ${total} sin leer`}
        aria-expanded={abierto}
        aria-haspopup="dialog"
        onClick={alternar}
      >
        <Icon name="bell" size={20} />
        {total > 0 && <span className="notif-insignia" aria-hidden="true">{total > 9 ? '9+' : total}</span>}
      </button>

      {/* En un portal: el backdrop-filter de la barra encerraría un panel fijo */}
      {abierto && createPortal(
        <>
          <div className="notif-fondo" data-testid="notif-fondo" onClick={cerrar} aria-hidden="true" />
          <div ref={panelRef} className="notif-panel" role="dialog" aria-modal="true" aria-label="Notificaciones" tabIndex={-1}>
            <div className="notif-cabecera">
              <h2>Notificaciones</h2>
              <button type="button" className="icon-button" aria-label="Cerrar notificaciones" onClick={cerrar}>
                <Icon name="close" size={20} />
              </button>
            </div>
            <button
              type="button"
              className="notif-todas"
              onClick={marcarTodas}
              disabled={total === 0 || marcandoTodas}
            >
              Marcar todas como leídas
            </button>
            <div className="notif-cuerpo">{contenido}</div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
