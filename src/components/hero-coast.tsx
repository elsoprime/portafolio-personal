import { HeroBirds } from '@/components/hero-birds';

/**
 * The life on the water and in the sky by day. Every bird, the black-necked swans included (stage A2, odd/tasks/aves-a2-cisnes.md in the resources repo),
 * is drawn by a script on one canvas (`HeroBirds`); the swans of the owner's lab (hero-lab/assets/coast.svg, S17), an inline SVG moved by CSS, were replaced
 * by the prototype's pair (odd/backlog/aves-ejemplos/cisnes.html). The two launches and the Caleuche left the hero in stage M6.3 (S8: the launches come back
 * redesigned in their own PR, the Caleuche in the kitchen view). Brightness and visibility follow the light of the moment through `--sunlight` and `--life` on `.hero`.
 */
export function HeroCoast() {
  return <HeroBirds />;
}
