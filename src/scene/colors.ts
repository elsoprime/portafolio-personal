import { Color, SRGBColorSpace } from 'three';
import type { Rgb } from './math';

/** sRGB triple (0..1 per channel, as authored in the artboard) -> three.js colour. */
export const srgb = (rgb: Rgb): Color => new Color().setRGB(rgb[0], rgb[1], rgb[2], SRGBColorSpace);

/** Writes an sRGB triple into an existing colour (uniform values keep their identity). */
export const setSrgb = (target: Color, rgb: Rgb): Color => target.setRGB(rgb[0], rgb[1], rgb[2], SRGBColorSpace);
