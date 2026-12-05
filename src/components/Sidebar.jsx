/**
 * Sidebar.jsx — Navegación lateral.
 * - modo 'escritorio': fijo, expandible/contraíble.
 * - modo 'tablet': contraído; al expandirlo se superpone al contenido.
 * - modo 'drawer' (móvil): panel lateral que se abre con la hamburguesa de la barra superior.
 *
 * - Arriba: logo + "SIGSU" y un botón (solo ícono) para contraer/expandir.
 * - Secciones "General" (opciones del rol) y "Vistas rápidas" (listas filtradas por ?vista=).
 * - Contadores de vistas rápidas: al montar (la misma llamada que hace la lista; las vistas
 *   con filtro del servidor, como reaperturas pendientes, con su propia llamada) y cada vez
 *   que una acción avisa que las solicitudes cambiaron (EVENTO_SOLICITUDES, igual para
 *   todos los roles); si falla, no se muestran. Si se piden varios conteos seguidos, solo
 *   cuenta la respuesta del último.
 * - Supervisor: las opciones `enVistas` (calificaciones bajas) van en "Vistas rápidas"
 *   con su propio contador de abiertas, que se recarga con el mismo aviso.
 * - Abajo: el usuario (nombre corto, rol) con cerrar sesión.
 * - Contraído: solo íconos; el nombre aparece como tooltip al pasar el mouse o con el foco.
 */
import { forwardRef, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ROLE_LABEL, ROLES } from '../config/constants';
import { nombreCorto, iniciales } from '../config/usuario';
import { VISTAS_RAPIDAS, rutaDeVista, contarVistas } from '../routes/vistasRapidas';
import { listar as listarRevisiones } from '../services/revisiones.js';
import { escucharCambiosSolicitudes } from '../services/eventosSolicitudes.js';
import Icon from './Icon';
import Logo from './Logo';

function ItemNav({ to, icon, label, activo, contraido, contador, unidad = 'solicitudes' }) {
  const tooltip = contador != null ? `${label} (${contador})` : label;
  return (
    <Link
      to={to}
      className={`nav-item${activo ? ' active' : ''}`}
      aria-current={activo ? 'page' : undefined}
      data-tooltip={contraido ? tooltip : undefined}
    >
      {icon && <Icon name={icon} />}
      <span className="nav-label">{label}</span>
      {contador != null && (
        <span className="nav-count">
          {contador}
          <span className="sr-only"> {unidad}</span>
        </span>
      )}
    </Link>
  );
}

const Sidebar = forwardRef(function Sidebar(
  { user, items = [], logout, contraido = false, onAlternar, modo = 'escritorio', abierto = false, onCerrar },
  ref,
) {
  const esDrawer = modo === 'drawer';
  const superpuesto = modo === 'tablet' && abierto;
  const { pathname } = useLocation();
  const [searchParams] = useSearchParams();
  const vistaActual = searchParams.get('vista');
  const rol = user?.rol;
  const configVistas = VISTAS_RAPIDAS[rol];

  // Contadores: al montar (misma llamada que la lista del rol) y tras cada acción que cambia estados
  const [conteos, setConteos] = useState(null);
  useEffect(() => {
    if (!configVistas) return undefined;
    let ultima = 0;
    const contar = () => {
      const esta = ++ultima;
      contarVistas(user)
        .then((c) => { if (esta === ultima) setConteos(c); })
        .catch(() => { if (esta === ultima) setConteos(null); });
    };
    contar();
    const dejarDeEscuchar = escucharCambiosSolicitudes(contar);
    return () => {
      ultima = -1;
      dejarDeEscuchar();
    };
    // Solo al montar o si cambia el usuario
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rol, user?.id]);

  const principal = items.find((i) => i.principal);
  const generales = items.filter((i) => !i.principal && !i.enVistas);
  const enVistas = items.filter((i) => i.enVistas);

  // Revisiones abiertas: al montar y con el mismo aviso de cambio (ej. al cerrar una)
  const [abiertas, setAbiertas] = useState(null);
  const tieneRevisiones = enVistas.length > 0;
  useEffect(() => {
    if (!tieneRevisiones) return undefined;
    let ultima = 0;
    const contar = () => {
      const esta = ++ultima;
      listarRevisiones()
        .then((lista) => { if (esta === ultima) setAbiertas(lista.length); })
        .catch(() => { if (esta === ultima) setAbiertas(null); });
    };
    contar();
    const dejarDeEscuchar = escucharCambiosSolicitudes(contar);
    return () => {
      ultima = -1;
      dejarDeEscuchar();
    };
  }, [tieneRevisiones]);
  const esActivoGeneral = (to) =>
    pathname === to && !(configVistas && to === configVistas.ruta && vistaActual);

  return (
    <aside
      ref={ref}
      tabIndex={-1}
      className={`sidebar${contraido ? ' contraido' : ''}${superpuesto ? ' superpuesto' : ''}${esDrawer ? ' drawer' : ''}${esDrawer && abierto ? ' abierto' : ''}`}
      {...(esDrawer ? { 'aria-label': 'Menú', ...(abierto ? { role: 'dialog', 'aria-modal': 'true' } : {}) } : {})}
    >
      <div className="sidebar-top">
        <Logo compact={contraido} subtitulo={false} />
        {esDrawer ? (
          <button
            type="button"
            className="icon-button dark sidebar-toggle"
            aria-label="Cerrar menú"
            onClick={onCerrar}
          >
            <Icon name="close" size={20} />
          </button>
        ) : (
          <button
            type="button"
            className="icon-button dark sidebar-toggle"
            aria-label={contraido ? 'Expandir menú lateral' : 'Contraer menú lateral'}
            aria-expanded={!contraido}
            aria-controls="sidebar-navegacion"
            data-tooltip={contraido ? 'Expandir menú' : undefined}
            onClick={onAlternar}
          >
            <Icon name={contraido ? 'chevron' : 'arrow'} size={18} />
          </button>
        )}
      </div>

      {principal && (
        <Link
          to={principal.to}
          className={`btn btn-primary sidebar-cta${pathname === principal.to ? ' active' : ''}`}
          data-tooltip={contraido ? principal.label : undefined}
        >
          <Icon name={principal.icon || 'plus'} size={18} />
          <span className="nav-label">{principal.label}</span>
        </Link>
      )}

      <nav id="sidebar-navegacion" className="sidebar-nav" aria-label="Navegación principal">
        <div className="sidebar-seccion" role="group" aria-labelledby="sidebar-sec-general">
          <div className="role-label" id="sidebar-sec-general">General</div>
          <div className="nav-list">
            {generales.map((item) => (
              <ItemNav
                key={item.to}
                to={item.to}
                icon={item.icon}
                label={item.label}
                activo={esActivoGeneral(item.to)}
                contraido={contraido}
              />
            ))}
          </div>
        </div>

        {configVistas && (
          <div className="sidebar-seccion" role="group" aria-labelledby="sidebar-sec-vistas">
            <div className="role-label" id="sidebar-sec-vistas">Vistas rápidas</div>
            <div className="nav-list">
              {configVistas.vistas.map((v) => (
                <ItemNav
                  key={v.id}
                  to={rutaDeVista(rol, v.id)}
                  icon={v.icon}
                  label={v.label}
                  activo={pathname === configVistas.ruta && vistaActual === v.id}
                  contraido={contraido}
                  contador={conteos ? conteos[v.id] : null}
                />
              ))}
              {enVistas.map((item) => (
                <ItemNav
                  key={item.to}
                  to={item.to}
                  icon={item.icon}
                  label={item.label}
                  activo={pathname === item.to}
                  contraido={contraido}
                  contador={abiertas}
                  unidad="abiertas"
                />
              ))}
            </div>
          </div>
        )}
      </nav>

      <div className="sidebar-foot">
        <div className="sidebar-profile">
          <div className={`avatar ${rol !== ROLES.SOLICITANTE ? 'staff' : ''}`} aria-hidden="true">
            {iniciales(user)}
          </div>
          <div className="sidebar-profile-datos">
            <strong title={user?.nombre || undefined}>{nombreCorto(user)}</strong>
            <small title={ROLE_LABEL[rol] || rol}>{ROLE_LABEL[rol] || rol}</small>
          </div>
          <button
            type="button"
            className="icon-button dark sidebar-salir"
            aria-label="Cerrar sesión"
            data-tooltip={contraido ? 'Cerrar sesión' : undefined}
            onClick={logout}
          >
            <Icon name="logout" size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
});

export default Sidebar;
