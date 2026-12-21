import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CodeIcon } from '@/components/code-icon';
import { TechLogo } from '@/components/tech-logo';

/**
 * What lucide-react 1.7.0 rendered for `<Code2 className='ti' aria-hidden='true' style={{ fill: 'none' }} />` (D15 removes the
 * package), minus its own `lucide lucide-code-xml` classes, which no stylesheet uses: same box, stroke and paths.
 */
const LUCIDE_CODE_XML =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ti" aria-hidden="true" style="fill:none"><path d="m18 16 4-4-4-4"></path><path d="m6 8-4 4 4 4"></path><path d="m14.5 4-5 16"></path></svg>';

describe('CodeIcon', () => {
  it('renders the generic code glyph exactly as the lucide icon it replaces', () => {
    expect(renderToStaticMarkup(createElement(CodeIcon))).toBe(LUCIDE_CODE_XML);
  });

  it('is what TechLogo shows for a technology without a brand icon', () => {
    expect(renderToStaticMarkup(createElement(TechLogo, { name: 'Tecnología sin marca' }))).toBe(LUCIDE_CODE_XML);
  });
});
