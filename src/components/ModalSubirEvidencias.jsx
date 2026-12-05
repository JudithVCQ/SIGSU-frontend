/**
 * ModalSubirEvidencias.jsx — Confirmación antes de subir evidencias.
 *
 * El backend no permite eliminar evidencias: antes de subir se muestra cada archivo
 * (miniatura si es imagen, nombre y tamaño) con el aviso de que no se podrá eliminar.
 * Un archivo con el mismo nombre y tamaño que una evidencia ya adjunta lleva el aviso
 * "Este archivo ya está adjunto". Cada archivo se puede quitar de la selección antes de subir.
 *
 * Props:
 * - archivos: [{ file: File, repetida: boolean }]
 * - onQuitar(indice), onCancel(), onConfirm()
 * - subiendo: deshabilita las acciones mientras se suben.
 */
import { useEffect, useMemo, useRef } from 'react';
import Button from './Button';
import Icon from './Icon';
import { formatTamano } from '../services/mappers.js';

export const AVISO_SIN_ELIMINAR =
  'Una vez subida, la evidencia queda en el historial de la solicitud y no se puede eliminar.';
export const AVISO_REPETIDA = 'Este archivo ya está adjunto';

const puedePrevisualizar = () => typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

function Miniatura({ file, url }) {
  if (url) return <img src={url} alt={`Vista previa de ${file.name}`} />;
  const esPdf = file.type === 'application/pdf';
  return (
    <span className="subir-ev-icono" role="img" aria-label={esPdf ? `Documento PDF: ${file.name}` : `Archivo: ${file.name}`}>
      <Icon name={file.type?.startsWith('image/') ? 'image' : 'file'} size={22} />
    </span>
  );
}

export default function ModalSubirEvidencias({ archivos = [], onQuitar, onCancel, onConfirm, subiendo = false }) {
  const modalRef = useRef(null);

  // Miniaturas locales de las imágenes; se liberan al cambiar la selección o cerrar
  const urls = useMemo(
    () => archivos.map(({ file }) => (
      file.type?.startsWith('image/') && puedePrevisualizar() ? URL.createObjectURL(file) : null
    )),
    [archivos],
  );
  useEffect(() => () => {
    urls.forEach((u) => { if (u && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(u); });
  }, [urls]);

  // El foco entra al diálogo al abrirlo
  useEffect(() => { modalRef.current?.focus(); }, []);

  useEffect(() => {
    const alPulsar = (e) => {
      if (e.key === 'Escape' && !subiendo) onCancel?.();
    };
    window.addEventListener('keydown', alPulsar);
    return () => window.removeEventListener('keydown', alPulsar);
  }, [onCancel, subiendo]);

  const titulo = archivos.length === 1 ? '¿Subir esta evidencia?' : `¿Subir ${archivos.length} evidencias?`;

  return (
    <div className="modal-layer" role="dialog" aria-modal="true" aria-labelledby="subir-ev-titulo" aria-describedby="subir-ev-aviso">
      <div className="modal subir-ev-modal" ref={modalRef} tabIndex={-1}>
        <div className="modal-icon subir-ev-modal-icono">
          <Icon name="upload" size={24} />
        </div>
        <h3 id="subir-ev-titulo">{titulo}</h3>
        <p id="subir-ev-aviso">{AVISO_SIN_ELIMINAR}</p>

        <ul className="subir-ev-lista" aria-label="Archivos por subir">
          {archivos.map(({ file, repetida }, i) => (
            <li key={`${file.name}-${file.size}-${i}`} className="subir-ev-item">
              <div className="subir-ev-thumb">
                <Miniatura file={file} url={urls[i]} />
              </div>
              <div className="subir-ev-datos">
                <strong title={file.name}>{file.name}</strong>
                <small>{formatTamano(file.size) || '0 KB'}</small>
                {repetida && (
                  <span className="subir-ev-repetida" role="note">
                    <Icon name="alert" size={14} /> {AVISO_REPETIDA}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="icon-button subir-ev-quitar"
                aria-label={`Quitar ${file.name} de la selección`}
                onClick={() => onQuitar?.(i)}
                disabled={subiendo}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>

        <div className="modal-actions">
          <Button variant="secondary" onClick={onCancel} disabled={subiendo}>
            Cancelar
          </Button>
          <Button variant="primary" icon="upload" onClick={onConfirm} disabled={subiendo || archivos.length === 0}>
            {subiendo ? 'Subiendo…' : 'Subir'}
          </Button>
        </div>
      </div>
    </div>
  );
}
