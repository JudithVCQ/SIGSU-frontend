/**
 * Acciones de una fila: botón secundario para el siguiente paso + "Ver detalle".
 * Sin siguiente paso se deja su espacio vacío para que los íconos queden alineados.
 * El menú "⋯" solo aparece si tiene dos opciones o más.
 */
import './tabla.css';
import Button from './Button';
import Icon from './Icon';
import MenuAcciones from './MenuAcciones';

export default function AccionesFila({ codigo, principal = null, menu = [], onVer, conPaso = true }) {
  return (
    <div className="row-acciones">
      {menu.length >= 2 && <MenuAcciones etiqueta={`Más acciones de ${codigo}`} acciones={menu} />}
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
