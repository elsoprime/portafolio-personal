/**
 * The generic code glyph for a technology without a brand icon (stack tiles, project and trajectory tech). Inline, so the site
 * needs no icon package (D15): the paths are Lucide's "code-xml" (ISC licence, lucide.dev), drawn with the same stroke.
 */
export function CodeIcon() {
  return (
    <svg
      xmlns='http://www.w3.org/2000/svg'
      width='24'
      height='24'
      viewBox='0 0 24 24'
      fill='none'
      stroke='currentColor'
      strokeWidth='2'
      strokeLinecap='round'
      strokeLinejoin='round'
      className='ti'
      aria-hidden='true'
      style={{ fill: 'none' }}
    >
      <path d='m18 16 4-4-4-4' />
      <path d='m6 8-4 4 4 4' />
      <path d='m14.5 4-5 16' />
    </svg>
  );
}
