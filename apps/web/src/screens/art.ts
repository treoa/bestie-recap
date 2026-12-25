// Decorative pictures for the HTML screens, from the same shapes as the cards.

import { garland, mandarin, sparkle } from '../cards/art.ts';
import { themes } from '../cards/theme.ts';
import { svgDataUrl } from '../share/image.ts';

export const heroImage = svgDataUrl(
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="470" viewBox="0 0 1080 470">',
    garland(themes.plum.ink),
    sparkle(210, 250, 34, themes.plum.accent),
    sparkle(880, 210, 24, themes.plum.ink),
    sparkle(790, 165, 16, themes.plum.accent),
    mandarin(350, 345, 84, -18),
    mandarin(735, 340, 96, 14),
    mandarin(540, 300, 140, -4),
    '</svg>',
  ].join(''),
);
