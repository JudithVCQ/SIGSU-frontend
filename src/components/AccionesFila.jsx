/**
 * Acciones de una fila: botón secundario para el siguiente paso + "Ver detalle".
 * Sin siguiente paso se deja su espacio vacío para que los íconos queden alineados.
 * Con una sola acción extra se muestra su ícono; el menú "⋯" solo con dos o más.
 */
import './tabla.css';
import Button from './Button';
import Icon from './Icon';
import MenuAcciones from './MenuAcciones';

export default function AccionesFila({ codigo, principal = null, menu = [], onVer, conPaso = true }) {
  const unica = menu.length === 1 ? menu[0] : null;
  return (
    <div className="row-acciones">
      {menu.length >= 2 && <MenuAcciones etiqueta={`Más acciones de ${codigo}`} acciones={menu} />}
      {unica && (
        <button
          type="button"
          className="icon-button accion-ver"
          aria-label={`${unica.label} de ${codigo}`}
          title={unica.label}
          onClick={unica.onClick}
        >
          <Icon name={unica.icon ?? 'edit'} size={18} />
        </button>
      )}
      {conPaso && (
        <span className="accion-paso">
          {principal && (
            <Button variant="secondary" size="sm" onClick={principal.onClick}>{principal.label}</Button>
          )}
        </span>
      )}
      <button
        type="button"
        className="icon-button accion-ver"
        aria-label={`Ver detalle de ${codigo}`}
        title="Ver detalle"
        onClick={onVer}
      >
        <Icon name="eye" size={18} />
      </button>
    </div>
  );
}
