export const ROLES = {
  SOLICITANTE: 'SOLICITANTE',
  TECNICO:     'TECNICO',
  SUPERVISOR:  'SUPERVISOR',
  ADMIN:       'ADMINISTRADOR',
};

export const ROLE_LABEL = {
  SOLICITANTE:  'Solicitante',
  TECNICO:      'Técnico',
  SUPERVISOR:   'Supervisor',
  ADMINISTRADOR:'Administrador',
};

// Vínculo del solicitante con la universidad (RegistroPublicoRequest.vinculo)
export const VINCULOS = {
  ESTUDIANTE:     'Estudiante',
  DOCENTE:        'Docente',
  ADMINISTRATIVO: 'Personal administrativo', // ERS 2.3 y RF-053
};

export const ROLE_HOME = {
  SOLICITANTE:  '/solicitante',
  TECNICO:      '/tecnico',
  SUPERVISOR:   '/supervisor',
  ADMINISTRADOR:'/admin/usuarios',
};

/**
 * Estados en el orden del ciclo de vida.
 * Incluye los 6 estados reales del backend (REGISTRADA y EN_EVALUACION
 * estaban ocultos con los mocks anteriores).
 */
export const ESTADOS = [
  'Registrada',
  'En evaluación',
  'Asignada',
  'En atención',
  'Resuelta',
  'Cerrada',
];

export const PRIORIDADES = ['Alta', 'Media', 'Baja'];
export const CATEGORIAS  = ['Mantenimiento', 'Soporte informático', 'Infraestructura', 'Trámites'];

// Dominio de correo institucional (supuesto del mockup; confirmar con la universidad)
export const EMAIL_DOMAIN = '@universidad.edu';

// Límites de evidencias: supuesto confirmado con backend pendiente (RF-007 / diagnóstico §9.9)
export const EVIDENCIA = {
  maxMB:         5,
  maxArchivos:   3,
  tipos:         ['image/jpeg', 'image/png', 'application/pdf'],
  formatosTexto: 'PNG, JPG o PDF · Máximo 3 archivos de 5 MB',
};

// Calificación del servicio (RN-017)
export const CALIFICACION = {
  puntajeMin:    1,
  puntajeMax:    5,
  maxComentario: 500,
  // RN-017: se puede calificar hasta 168 horas calendario después del cierre
  horasPlazoTrasCierre: 168,
  etiquetas: {
    1: 'Muy insatisfecho',
    2: 'Insatisfecho',
    3: 'Neutral',
    4: 'Satisfecho',
    5: 'Muy satisfecho',
  },
};
