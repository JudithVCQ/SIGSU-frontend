// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { esEvidenciaRepetida, origenEvidencia } from '../services/evidencias.js';
import EvidenciaCard from '../components/EvidenciaCard';

const AVISO = 'Una vez subida, la evidencia queda en el historial de la solicitud y no se puede eliminar.';

const tecnico = { id: 9, nombre: 'Diego Morales', rol: 'TECNICO' };
const base = {
  id: 7,
  codigo: 'SOL-2026-000007',
  titulo: 'Proyector sin señal',
  descripcion: 'No detecta HDMI',
  ubicacion: 'Aula 205',
  responsableId: 9,
  responsable: 'Diego Morales',
  solicitanteId: 5,
  solicitante: 'Camila Rojas',
  estadoApi: 'EN_ATENCION',
  estado: 'En atención',
};

const archivo = (nombre, bytes, tipo = 'image/png') => new File([new Uint8Array(bytes)], nombre, { type: tipo });

const adjunta = {
  id: 1, nombreArchivo: 'pantalla.png', nombre: 'pantalla.png', tipoMime: 'image/png',
  tamanoBytes: 2048, tamano: '2 KB', autorId: 5, autorNombre: 'Camila Rojas',
};

describe('esEvidenciaRepetida', () => {
  it('mismo nombre y mismo tamaño en bytes: repetida', () => {
    expect(esEvidenciaRepetida(archivo('pantalla.png', 2048), [adjunta])).toBe(true);
  });

  it('mismo nombre con otro tamaño, u otro nombre con el mismo tamaño: no repetida', () => {
    expect(esEvidenciaRepetida(archivo('pantalla.png', 4096), [adjunta])).toBe(false);
    expect(esEvidenciaRepetida(archivo('otra.png', 2048), [adjunta])).toBe(false);
    expect(esEvidenciaRepetida(archivo('pantalla.png', 2048), [])).toBe(false);
  });

  it('si solo hay tamaño en texto (mocks), compara con el texto de ese tamaño', () => {
    const f = archivo('foto.jpg', Math.round(1.1 * 1024 * 1024), 'image/jpeg');
    expect(esEvidenciaRepetida(f, [{ nombre: 'foto.jpg', tamano: '1.1 MB' }])).toBe(true);
    expect(esEvidenciaRepetida(f, [{ nombre: 'foto.jpg', tamano: '2.0 MB' }])).toBe(false);
  });
});

describe('origenEvidencia', () => {
  it('por id: solicitante o técnico responsable', () => {
    expect(origenEvidencia({ autorId: 5 }, base)).toBe('Solicitante');
    expect(origenEvidencia({ autorId: 9 }, base)).toBe('Técnico');
  });

  it('sin ids (mocks), por nombre', () => {
    expect(origenEvidencia({ autorId: null, autorNombre: 'camila rojas' }, base)).toBe('Solicitante');
    expect(origenEvidencia({ autorId: null, autorNombre: 'Diego Morales' }, base)).toBe('Técnico');
  });

  it('autor que no es ninguno de los dos, o sin datos: vacío', () => {
    expect(origenEvidencia({ autorId: 33, autorNombre: 'Otra Persona' }, base)).toBe('');
    expect(origenEvidencia({}, base)).toBe('');
    expect(origenEvidencia({ autorId: 5 }, null)).toBe('');
  });
});

describe('EvidenciaCard: quién la subió', () => {
  it('muestra autorNombre y si fue el solicitante o el técnico', () => {
    render(<EvidenciaCard evidencia={adjunta} origen="Solicitante" />);
    expect(screen.getByText(/Subida por Camila Rojas/)).toHaveTextContent('Subida por Camila Rojas · Solicitante');
  });

  it('sin autor ni origen no muestra la línea', () => {
    render(<EvidenciaCard evidencia={{ nombre: 'a.pdf', tamano: '1 MB' }} />);
    expect(screen.queryByText(/Subida por/)).not.toBeInTheDocument();
  });
});

describe('AtencionSolicitud: confirmación antes de subir evidencias', () => {
  let subir;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:vista-previa');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    delete URL.createObjectURL;
    delete URL.revokeObjectURL;
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  async function abrir(evidencias = [adjunta]) {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.resetModules();
    const solicitudes = await import('../services/solicitudes.js');
    const auth = await import('../hooks/useAuth');
    vi.spyOn(auth, 'useAuth').mockReturnValue({ user: tecnico });
    vi.spyOn(solicitudes, 'getSolicitudByCodigo').mockResolvedValue(base);
    vi.spyOn(solicitudes, 'getSeguimientos').mockResolvedValue([]);
    vi.spyOn(solicitudes, 'getEvidencias').mockResolvedValue(evidencias);
    subir = vi.spyOn(solicitudes, 'subirEvidencia').mockImplementation(async (_id, f) => ({
      id: 99, nombreArchivo: f.name, nombre: f.name, tipoMime: f.type, tamanoBytes: f.size,
      tamano: '4 KB', autorId: 9, autorNombre: 'Diego Morales',
    }));
    const { default: AtencionSolicitud } = await import('../solicitudes/AtencionSolicitud.jsx');
    const { container } = render(
      <MemoryRouter initialEntries={['/tecnico/atencion/SOL-2026-000007']}>
        <Routes><Route path="/tecnico/atencion/:id" element={<AtencionSolicitud />} /></Routes>
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: /Proyector sin señal/ });
    const input = container.querySelector('input[type="file"]');
    const elegir = (...files) => fireEvent.change(input, { target: { files } });
    return { elegir };
  }

  it('al elegir un archivo no lo sube: muestra el modal con miniatura, nombre, tamaño y aviso', async () => {
    const { elegir } = await abrir();
    elegir(archivo('tablero.png', 4096));

    const modal = await screen.findByRole('dialog', { name: '¿Subir esta evidencia?' });
    expect(subir).not.toHaveBeenCalled();
    expect(within(modal).getByText(AVISO)).toBeInTheDocument();
    expect(within(modal).getByText('tablero.png')).toBeInTheDocument();
    expect(within(modal).getByText('4 KB')).toBeInTheDocument();
    expect(within(modal).getByAltText('Vista previa de tablero.png')).toHaveAttribute('src', 'blob:vista-previa');
    expect(within(modal).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(within(modal).getByRole('button', { name: 'Subir' })).toBeInTheDocument();
  });

  it('un PDF se muestra sin miniatura de imagen', async () => {
    const { elegir } = await abrir();
    elegir(archivo('informe.pdf', 3000, 'application/pdf'));
    const modal = await screen.findByRole('dialog');
    expect(within(modal).getByRole('img', { name: 'Documento PDF: informe.pdf' })).toBeInTheDocument();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('Cancelar cierra el modal sin subir nada', async () => {
    const { elegir } = await abrir();
    elegir(archivo('tablero.png', 4096));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(subir).not.toHaveBeenCalled();
  });

  it('Subir sube cada archivo confirmado y lo agrega a la galería', async () => {
    const { elegir } = await abrir();
    elegir(archivo('tablero.png', 4096), archivo('informe.pdf', 3000, 'application/pdf'));
    const modal = await screen.findByRole('dialog', { name: '¿Subir 2 evidencias?' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Subir' }));

    await waitFor(() => expect(subir).toHaveBeenCalledTimes(2));
    expect(subir).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'tablero.png' }));
    expect(subir).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'informe.pdf' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const autores = screen.getAllByText(/Subida por Diego Morales/);
    expect(autores).toHaveLength(2);
    autores.forEach((a) => expect(a).toHaveTextContent('Subida por Diego Morales · Técnico'));
  });

  it('un archivo con el mismo nombre y tamaño que una evidencia adjunta lleva el aviso', async () => {
    const { elegir } = await abrir();
    elegir(archivo('pantalla.png', 2048), archivo('nueva.png', 1500));
    const modal = await screen.findByRole('dialog');
    const items = within(modal).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('pantalla.png');
    expect(within(items[0]).getByText('Este archivo ya está adjunto')).toBeInTheDocument();
    expect(within(items[1]).queryByText('Este archivo ya está adjunto')).not.toBeInTheDocument();
  });

  it('se puede quitar un archivo de la selección antes de subir', async () => {
    const { elegir } = await abrir();
    elegir(archivo('pantalla.png', 2048), archivo('nueva.png', 1500));
    const modal = await screen.findByRole('dialog');
    fireEvent.click(within(modal).getByRole('button', { name: 'Quitar pantalla.png de la selección' }));
    expect(within(modal).queryByText('pantalla.png')).not.toBeInTheDocument();
    fireEvent.click(within(modal).getByRole('button', { name: 'Subir' }));
    await waitFor(() => expect(subir).toHaveBeenCalledTimes(1));
    expect(subir).toHaveBeenCalledWith(7, expect.objectContaining({ name: 'nueva.png' }));
  });

  it('los archivos con formato no admitido no llegan al modal', async () => {
    const { elegir } = await abrir();
    elegir(archivo('notas.txt', 100, 'text/plain'));
    expect(await screen.findByText(/Formato no admitido en "notas.txt"/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cada tarjeta indica quién subió la evidencia y si fue el solicitante', async () => {
    await abrir();
    expect(await screen.findByText(/Subida por Camila Rojas/)).toHaveTextContent('Subida por Camila Rojas · Solicitante');
  });
});
