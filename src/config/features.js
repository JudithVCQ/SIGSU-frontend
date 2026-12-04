/**
 * Funciones que esperan un endpoint del backend. Con mocks funcionan completas;
 * con la API real quedan ocultas hasta que el flag pase a true.
 * El contrato propuesto está en docs/contrato-propuesto.md.
 */
const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === 'true';

export const features = {
  // Aprobar o rechazar reaperturas: falta un GET que devuelva el reaperturaId.
  // Al activarlo, implementar consultarPendienteId en services/reaperturas.js.
  decidirReapertura: USE_MOCKS,
};
