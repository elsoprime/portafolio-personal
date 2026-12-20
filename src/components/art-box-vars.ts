import { cssVars } from '@/lib/css-vars';
import { HERO_ASSETS } from '@/lib/hero-assets';
import { HERO_FRAMING, houseCluster } from '@/lib/hero-layout';

/**
 * CSS variables of the picture box (`.art-box` in globals.css does the same arithmetic as `artLayout` in
 * hero-layout.ts). The picture and the house hotspots both take them, so they share one frame.
 */
export function artBoxVars() {
  const cluster = houseCluster(HERO_ASSETS);
  return cssVars({
    '--ar': HERO_ASSETS.width / HERO_ASSETS.height,
    '--hz': `${((HERO_ASSETS.horizon / HERO_ASSETS.height) * 100).toFixed(2)}%`,
    '--fit': (HERO_FRAMING.houseFit * HERO_ASSETS.width) / (cluster.right - cluster.left),
    '--hx': cluster.center,
    '--fx': HERO_FRAMING.focusX,
    '--fx-narrow': HERO_FRAMING.focusXNarrow,
    '--crop': HERO_FRAMING.cropTop,
    '--inset-narrow': `${HERO_FRAMING.insetNarrow}px`,
  });
}
