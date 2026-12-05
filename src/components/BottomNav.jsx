import { NavLink } from 'react-router-dom';
import Icon from './Icon';

/**
 * Barra inferior (solo móvil): secciones principales del rol.
 * Cerrar sesión no va aquí: está en el drawer y en el bloque de usuario del sidebar.
 * Su altura es fija (--bottom-nav-altura) para que .content reserve exactamente ese espacio.
 */
export default function BottomNav({ items = [] }) {
  return (
    <nav className="bottom-nav" aria-label="Navegación móvil">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end
          className={({ isActive }) => (isActive ? 'active' : '')}
        >
          {item.icon && <Icon name={item.icon} size={20} />}
          <span>{item.short || item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
