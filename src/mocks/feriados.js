// TEMPORAL: calendario de feriados simulado (modo mocks). Mismo formato que FeriadoResponse.
import { FERIADOS_PE } from '../config/calendario';

const NOMBRES = {
  '01-01': 'Año Nuevo',
  '04-02': 'Jueves Santo',
  '04-03': 'Viernes Santo',
  '05-01': 'Día del Trabajo',
  '06-07': 'Batalla de Arica y Día de la Bandera',
  '06-29': 'San Pedro y San Pablo',
  '07-23': 'Día de la Fuerza Aérea del Perú',
  '07-28': 'Fiestas Patrias',
  '07-29': 'Fiestas Patrias',
  '08-06': 'Batalla de Junín',
  '08-30': 'Santa Rosa de Lima',
  '10-08': 'Combate de Angamos',
  '11-01': 'Día de Todos los Santos',
  '12-08': 'Inmaculada Concepción',
  '12-09': 'Batalla de Ayacucho',
  '12-25': 'Navidad',
};

const semilla = () => ({
  version: 1,
  vigenteDesde: '2026-01-01T05:00:00',
  feriados: FERIADOS_PE.map((fecha) => ({ fecha, nombre: NOMBRES[fecha.slice(5)] ?? 'Feriado' })),
});

let vigente = semilla();

const nuevaVersion = (feriados) => {
  vigente = { version: vigente.version + 1, vigenteDesde: new Date().toISOString(), feriados };
  return vigente;
};

export function getCalendarioMock() {
  return vigente;
}

export function crearCalendarioMock({ feriados }) {
  return nuevaVersion(feriados);
}

export function eliminarFeriadoMock(fecha) {
  if (!vigente.feriados.some((f) => f.fecha === fecha)) {
    throw Object.assign(new Error('No hay un feriado en esa fecha.'), { status: 404 });
  }
  return nuevaVersion(vigente.feriados.filter((f) => f.fecha !== fecha));
}

/** Solo para pruebas. */
export function resetFeriadosMock() {
  vigente = semilla();
}
