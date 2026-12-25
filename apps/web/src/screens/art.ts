// Decorative pictures for the HTML screens, drawn with the same lettering as the cards.

import { burst, sparkle } from '../cards/art.ts';
import { bentWord, type Edge } from '../cards/lettering.ts';
import { BLACK, ORANGE } from '../cards/theme.ts';
import { svgDataUrl } from '../share/image.ts';

const flat = (y: number): Edge => () => y;
const middle: Edge = (u) => 262 + 40 * Math.sin(Math.PI * 2 * u * 0.9 + 0.4);

export const heroImage = svgDataUrl(
  [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="520" viewBox="0 0 1080 520">',
    bentWord('2K26', 70, 940, flat(40), (u) => middle(u) - 11, ORANGE),
    bentWord('RECAP', 70, 940, (u) => middle(u) + 11, flat(490), ORANGE),
    sparkle(1038, 52, 34, BLACK),
    burst(70, 480, 62, BLACK, 100),
    '</svg>',
  ].join(''),
);
