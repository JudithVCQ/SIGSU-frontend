import { ROLES as R } from '../config/constants';

// Navegación lateral por rol (UX/UI sección 4 y prototipos)
export const NAV_BY_ROLE = {
  [R.SOLICITANTE]: [
    { to: '/solicitante', label: 'Inicio', short: 'Inicio', icon: 'home' },
    { to: '/solicitante/solicitudes', label: 'Mis solicitudes', short: 'Solicitudes', icon: 'file' },
    // principal: en el sidebar se muestra como botón destacado arriba (BottomNav no cambia)
    { to: '/solicitante/nueva', label: 'Nueva solicitud', short: 'Nueva', icon: 'plus', principal: true },
  ],
  [R.SUPERVISOR]: [
    { to: '/supervisor', label: 'Dashboard', short: 'Dashboard', icon: 'grid' },
    { to: '/supervisor/solicitudes', label: 'Solicitudes', short: 'Solicitudes', icon: 'file' },
    { to: '/supervisor/asignacion', label: 'Asignación', short: 'Asignar', icon: 'users' },
    // enVistas: en el sidebar va en "Vistas rápidas" con el contador de abiertas
    { to: '/supervisor/revisiones', label: 'Calificaciones bajas', short: 'Revisiones', icon: 'alert', enVistas: true },
  ],
  [R.TECNICO]: [
    { to: '/tecnico', label: 'Mis asignaciones', short: 'Asignaciones', icon: 'file' },
  ],
  [R.ADMIN]: [
    { to: '/admin/usuarios', label: 'Usuarios', short: 'Usuarios', icon: 'users' },
    { to: '/admin/catalogos', label: 'Catálogos', short: 'Catálogos', icon: 'layers' },
    { to: '/admin/politicas', label: 'Política de plazos', short: 'Plazos', icon: 'settings' },
    { to: '/admin/feriados', label: 'Feriados', short: 'Feriados', icon: 'clock' },
  ],
};
