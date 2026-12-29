import './mensaje-bosque.css';

/** The two texts of the profile the owner types in Strapi (`forestTitle`, `forestMessage`); either may be missing. */
export type MensajeBosqueProps = { titulo?: string; texto?: string };

/**
 * The message over «Chiloé adentro» (mensaje-bosque, S4–S6). Real HTML, so it sits next to the band, not inside it: the band is
 * `aria-hidden` (decorative) and nothing inside an `aria-hidden` box is exposed. A zero-height box right after the band, as wide as it,
 * holds the shadow of the lower third and the text over the band's bottom (mensaje-bosque.css, design/mensaje-bosque/01-tercio-pintado.html);
 * it takes no pointer or touch, and adds no height (CLS 0). The batten is decoration, hidden from assistive technology.
 * Without title and text nothing renders: the band stays as it was.
 */
export function MensajeBosque({ titulo, texto }: MensajeBosqueProps) {
  if (!titulo && !texto) return null;
  return (
    <div className='mensaje-bosque' data-mensaje-bosque=''>
      <div className='mensaje-bosque-caja reveal'>
        <span className='mensaje-bosque-filete' aria-hidden='true' />
        {titulo ? <h3 className='mensaje-bosque-titulo'>{titulo}</h3> : null}
        {texto ? <p className='mensaje-bosque-texto'>{texto}</p> : null}
      </div>
    </div>
  );
}
