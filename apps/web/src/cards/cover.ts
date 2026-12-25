// The first page of the story: giant bent lettering over an original collage.

import { bubble, burst, collage, halftone, mandarin, mountains, sparkle } from './art.ts';
import { frame, yearOf } from './frame.ts';
import { bentWord, type Edge } from './lettering.ts';
import type { Card } from './parts.ts';
import { CONTENT_WIDTH, WIDTH, text } from './svg.ts';
import { themes } from './theme.ts';

const LEFT = 108;
const WORDS_WIDTH = 864;
const GAP = 26;

const flat = (y: number): Edge => () => y;
const wave =
  (y: number, height: number, phase: number): Edge =>
  (u) =>
    y + height * Math.sin(Math.PI * 2 * u * 0.9 + phase);

/** Three rows that share their wavy edges; the top and bottom of the block stay flat. */
export function stackedWords(words: [string, string, string], fill: string): string {
  const edges: Edge[] = [flat(344), wave(612, 58, 0.4), wave(884, 58, 2.2), flat(1148)];
  return words
    .map((word, i) => {
      const top = edges[i] ?? flat(0);
      const bottom = edges[i + 1] ?? flat(0);
      return bentWord(
        word,
        LEFT,
        WORDS_WIDTH,
        (u) => top(u) + (i === 0 ? 0 : GAP / 2),
        (u) => bottom(u) - (i === words.length - 1 ? 0 : GAP / 2),
        fill,
      );
    })
    .join('');
}

/** Mountains, a sun, and two phones' worth of chatter, in three inks. */
function banner(): string {
  const { black, orange, paper, yellow, grey } = collage;
  return [
    `<clipPath id="banner"><rect x="${LEFT}" y="1184" width="${WORDS_WIDTH}" height="330"/></clipPath>`,
    `<g clip-path="url(#banner)">`,
    `<rect x="${LEFT}" y="1184" width="${WORDS_WIDTH}" height="330" fill="${black}"/>`,
    `<circle cx="770" cy="1330" r="120" fill="${orange}"/>`,
    halftone(LEFT, 1190, 17, 8, 26, orange),
    mountains(LEFT, LEFT + WORDS_WIDTH, 1520, 250, 21, grey, paper),
    mountains(LEFT, LEFT + WORDS_WIDTH, 1520, 120, 4, black),
    bubble(170, 1240, 260, 100, paper, black, 'left'),
    bubble(470, 1340, 230, 92, orange, black, 'right'),
    burst(930, 1230, 90, yellow, 100),
    sparkle(560, 1246, 30, paper),
    mandarin(890, 1456, 46, 12),
    '</g>',
  ].join('');
}

export const cover: Card = {
  svg: (ctx) => {
    const theme = themes.paper;
    const t = ctx.t.card.cover;
    const year = yearOf(ctx);
    const [first, last] = t.words;
    const spaced = (y: number, value: string, size: number, weight: number, spacing: number) =>
      text(WIDTH / 2, y, value, {
        size,
        weight,
        spacing,
        anchor: 'middle',
        fill: theme.ink,
        maxWidth: CONTENT_WIDTH,
      });
    return frame(
      ctx,
      theme,
      'cover',
      [
        spaced(306, t.greeting, 40, 900, 20),
        stackedWords([first, `2K${year.slice(2)}`, last], theme.me),
        banner(),
        spaced(1600, t.thanks, 40, 700, 6),
      ].join(''),
    );
  },
  alt: (ctx) => ctx.t.card.cover.alt(yearOf(ctx), ctx.names.me, ctx.names.friend),
};
