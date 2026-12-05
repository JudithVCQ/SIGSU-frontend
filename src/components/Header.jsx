/**
 * Header.jsx — Barra superior: muestra la ruta de navegación de la página actual.
 * El usuario y cerrar sesión están en el sidebar; las notificaciones, a la derecha.
 */
import { Fragment } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { migasDePan } from '../routes/migas';
import Icon from './Icon';
import CampanaNotificaciones from './CampanaNotificaciones';

export default function Header({ rol, usuario, onAbrirMenu, menuAbierto = false, migaActual = null }) {
  const { pathname, search } = useLocation();
  // La etiqueta fijada por la página (useMigaActual) solo vale para su propia ruta
  const etiquetaActual = migaActual?.ruta === pathname ? migaActual.etiqueta : '';
  const migas = migasDePan(pathname, search, rol, etiquetaActual);

  return (
    <header className="topbar">
      {onAbrirMenu && (
        <button
          type="button"
          className="icon-button menu-hamburguesa"
          aria-label="Abrir menú"
          aria-expanded={menuAbierto}
          onClick={onAbrirMenu}
        >
          <Icon name="menu" size={22} />
        </button>
      )}
      <nav aria-label="Ruta de navegación" className="migas">
        <ol>
          {migas.map((m, i) => {
            const ultima = i === migas.length - 1;
            const clase = `migas-item${m.codigo ? ' migas-codigo' : ''}`;
            return (
              <Fragment key={`${i}-${m.label}`}>
                {i > 0 && <li className="migas-sep" aria-hidden="true">›</li>}
                <li className={clase}>
                  {ultima || !m.to ? (
                    <span aria-current={ultima ? 'page' : undefined}>{m.label}</span>
                  ) : (
                    <Link to={m.to}>{m.label}</Link>
                  )}
                </li>
              </Fragment>
            );
          })}
        </ol>
      </nav>
      {usuario && <CampanaNotificaciones usuario={usuario} />}
    </header>
  );
}
