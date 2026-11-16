/**
 * Props para que toda una tarjeta (móvil) abra el detalle al tocarla.
 * Los botones, enlaces y menús de la tarjeta conservan su propia acción.
 */
export function tarjetaClicable(abrir) {
  return {
    onClick: (e) => {
      if (e.target.closest('button, a, [role="menu"]')) return;
      abrir();
    },
  };
}
