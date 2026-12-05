import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = path.resolve(__dirname, '..', '..');
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');

function token(nombre) {
  const m = leer('src', 'styles', 'tokens.css').match(new RegExp(`--${nombre}:\\s*(#[0-9A-Fa-f]{3,8})`));
  return m?.[1].toUpperCase();
}

describe('Favicon y título de la pestaña', () => {
  const html = leer('index.html');
  const svg = leer('public', 'favicon.svg');

  it('index.html enlaza el favicon SVG y tiene el título completo', () => {
    expect(html).toMatch(/<link rel="icon" type="image\/svg\+xml" href="\/favicon\.svg"\/>/);
    expect(html).toContain('<title>SIGSU · Sistema Integrado de Gestión de Solicitudes Universitarias</title>');
  });

  it('el favicon es el logo del sidebar (misma geometría que LogoMarca)', () => {
    const logo = leer('src', 'components', 'Logo.jsx');
    for (const forma of [
      'viewBox="0 0 36 36"',
      'rx="10"',
      'd="M9 26 L18 18 L27 10"',
      'cx="9" cy="26" r="3"',
      'cx="18" cy="18" r="3"',
      'cx="27" cy="10" r="5.2"',
      'd="M24.6 10.2 l1.8 1.8 l3.2 -3.6"',
    ]) {
      expect(logo).toContain(forma);
      expect(svg).toContain(forma);
    }
  });

  it('usa los colores de la marca definidos en tokens.css', () => {
    const colores = [...svg.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{3,8})"/g)].map((m) => m[1].toUpperCase());
    expect(new Set(colores)).toEqual(new Set([token('primario'), token('superficie'), token('acento'), token('texto')]));
    expect(svg).toMatch(new RegExp(`<rect[^>]*fill="${token('primario')}"`, 'i'));
    expect(svg).toMatch(new RegExp(`r="5.2" fill="${token('acento')}"`, 'i'));
  });
});
