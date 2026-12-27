import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ProjectKitchen } from './project-kitchen';
import { ProjectFicha } from './project-ficha';
import type { Mito } from '@/types/content';

const mito = (figura: Mito['figura']): Mito => ({ id: 1, documentId: figura, figura, nombre: `Nombre ${figura}`, origen: `Origen ${figura}`, impacto: `Impacto ${figura}`, publishedAt: '2026-12-26T00:00:00.000Z' });

describe('la repisa de mitos', () => {
  it.each([
    { myths: [] },
    { myths: [mito('trauco')] },
    { myths: [mito('trauco'), mito('pincoya'), mito('camahueto')] },
  ])('mantiene las tres tallas y habilita solo las glosas publicadas: %j', ({ myths }) => {
    const html = renderToStaticMarkup(createElement(ProjectKitchen, { myths }));
    for (const figura of ['pincoya', 'camahueto', 'trauco']) {
      expect(html.match(new RegExp(`data-carving="${figura}"`, 'g'))).toHaveLength(1);
    }
    expect((html.match(/class="kitchen-hotspot/g) ?? [])).toHaveLength(myths.length);
    expect(html).not.toContain('Ver todos los proyectos');
    expect(html).not.toContain('Nadie está asignado');
    for (const published of myths) {
      expect(html).toMatch(new RegExp(`data-carving="${published.figura}"[^>]*>[\\s\\S]*?${published.nombre}`));
    }
    expect(html.indexOf('data-carving="pincoya"')).toBeLessThan(html.indexOf('data-carving="camahueto"'));
    expect(html.indexOf('data-carving="camahueto"')).toBeLessThan(html.indexOf('data-carving="trauco"'));
  });

  it('mantiene una capa móvil y una sombra fija para cada talla, publicada o decorativa', () => {
    const html = renderToStaticMarkup(createElement(ProjectKitchen, { myths: [mito('trauco')] }));
    expect((html.match(/class="carving-figure"/g) ?? [])).toHaveLength(3);
    expect((html.match(/class="carving-contact"/g) ?? [])).toHaveLength(3);
    expect((html.match(/class="carving-shine"/g) ?? [])).toHaveLength(3);
    for (const figura of ['pincoya', 'camahueto', 'trauco']) {
      expect(html).toContain(`background-image:url(/interior/${figura}.webp)`);
    }
  });

  it('renders the selected myth text and artwork without project content', () => {
    const myth = { ...mito('camahueto'), origen: 'Primero\n\nSegundo', impacto: 'Cultura viva' };
    const html = renderToStaticMarkup(createElement(ProjectFicha, { myth, onClose: () => undefined }));
    expect(html).toContain('Nombre camahueto');
    expect(html).toContain('Origen');
    expect(html).toContain('Primero\n\nSegundo');
    expect(html).toContain('Impacto en la cultura chilota');
    expect(html).toContain('Cultura viva');
    expect(html).toContain('/hero/mitos/camahueto.webp');
    expect(html).not.toContain('object-preview');
    expect(html).not.toContain('Tecnologías');
  });
});
