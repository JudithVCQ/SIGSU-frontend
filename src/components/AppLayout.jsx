/**
 * AppLayout.jsx — Estructura de la app autenticada.
 * - Escritorio (≥ 1024px): sidebar fijo, expandible/contraíble (se recuerda).
 * - Tablet (640–1023px): sidebar contraído (solo íconos); al expandirlo se superpone al contenido.
 * - Móvil (< 640px): sin sidebar fijo; botón hamburguesa en la barra superior abre un drawer.
 *   BottomNav con las secciones principales.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useSidebarContraido } from '../hooks/useSidebarContraido';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { useTrampaFoco } from '../hooks/useTrampaFoco';
import { MigaActualContext } from '../hooks/useMigaActual';
import { NAV_BY_ROLE } from '../routes/navConfig';
import Sidebar from './Sidebar';
import Header from './Header';
import BottomNav from './BottomNav';

export default function AppLayout() {
  const { user, logout } = useAuth();
  const items = (user && NAV_BY_ROLE[user.rol]) || [];
  const [contraidoEscritorio, alternarEscritorio] = useSidebarContraido();
  const bp = useBreakpoint();
  const location = useLocation();
  const sidebarRef = useRef(null);
  // Última miga fijada por la página actual (useMigaActual): { ruta, etiqueta } o null
  const [migaActual, setMigaActual] = useState(null);

  // El menú queda abierto solo para la ubicación y el tamaño en que se abrió:
  // al navegar o cambiar de tamaño se cierra sin necesidad de un efecto.
  const contexto = `${location.key}|${bp}`;
  const [abiertoEn, setAbiertoEn] = useState(null);
  const abierto = abiertoEn === contexto;
  const cerrar = useCallback(() => setAbiertoEn(null), []);
  const alternarAbierto = useCallback(
    () => setAbiertoEn((actual) => (actual === contexto ? null : contexto)),
    [contexto],
  );

  const modo = bp === 'movil' ? 'drawer' : bp === 'tablet' ? 'tablet' : 'escritorio';
  const drawerAbierto = modo === 'drawer' && abierto;
  const tabletExpandido = modo === 'tablet' && abierto;
  const contraido = modo === 'escritorio' ? contraidoEscritorio : modo === 'tablet' ? !abierto : false;

  // Drawer: foco atrapado, Esc cierra y el foco vuelve a la hamburguesa
  useTrampaFoco(sidebarRef, drawerAbierto, cerrar);

  // Tablet expandido: Esc cierra
  useEffect(() => {
    if (!tabletExpandido) return undefined;
    const alPulsar = (e) => { if (e.key === 'Escape') cerrar(); };
    document.addEventListener('keydown', alPulsar);
    return () => document.removeEventListener('keydown', alPulsar);
  }, [tabletExpandido, cerrar]);

  // En tablet el contenido reserva siempre el ancho contraído (el sidebar expandido se superpone)
  const shellContraido = modo === 'escritorio' ? contraidoEscritorio : modo === 'tablet';

  return (
    <div className={`app-shell${shellContraido ? ' sidebar-contraido' : ''}`}>
      <Sidebar
        ref={sidebarRef}
        user={user}
        items={items}
        logout={logout}
        contraido={contraido}
        modo={modo}
        abierto={abierto}
        onAlternar={modo === 'escritorio' ? alternarEscritorio : alternarAbierto}
        onCerrar={cerrar}
      />
      {(drawerAbierto || tabletExpandido) && (
        <div className="sidebar-backdrop" onClick={cerrar} aria-hidden="true" />
      )}
      <div className="main-shell">
        <Header
          rol={user?.rol}
          usuario={user}
          onAbrirMenu={modo === 'drawer' ? alternarAbierto : undefined}
          menuAbierto={drawerAbierto}
          migaActual={migaActual}
        />
        <main className="content">
          <MigaActualContext.Provider value={setMigaActual}>
            <Outlet />
          </MigaActualContext.Provider>
        </main>
      </div>
      <BottomNav items={items} />
    </div>
  );
}
