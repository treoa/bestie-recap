// The first page of the story: the year in giant flowing letters, and one Japanese word
// for this pair, picked from their own numbers, beside a print.

import { coverWord, type CoverWord, type CoverWordId } from '@bestie/core';
import { formatters } from '../i18n/format.ts';
import { box, print } from './art.ts';
import type { CardContext } from './context.ts';
import { POSTER, RIGHT, frame, yearOf } from './frame.ts';
import { liquid } from './lettering.ts';
import type { Card } from './parts.ts';
import type { PrintName } from './prints.ts';
import { WIDTH, estimateWidth, text } from './svg.ts';
import { BLACK, ORANGE, PAPER, WHITE } from './theme.ts';

/** The panel beside the print. Small print is `ink`, the large word takes `big`. */
const GROUNDS = {
  orange: { field: ORANGE, ink: BLACK, big: WHITE },
  black: { field: BLACK, ink: WHITE, big: ORANGE },
  // Framed, since it would otherwise vanish into the paper around it.
  paper: { field: PAPER, ink: BLACK, big: ORANGE },
};

/** Every word has a print of its own, chosen for what the word means. */
export const COVER_LOOK: Record<
  CoverWordId,
  { print: PrintName; ground: keyof typeof GROUNDS }
> = {
  warai: { print: 'smile', ground: 'orange' },
  tsuzuku: { print: 'carp', ground: 'orange' },
  koe: { print: 'actor', ground: 'orange' },
  yoru: { print: 'night', ground: 'black' },
  asa: { print: 'fuji', ground: 'paper' },
  hayai: { print: 'gust', ground: 'orange' },
  tomo: { print: 'umbrella', ground: 'orange' },
  haru: { print: 'plum', ground: 'paper' },
  natsu: { print: 'shower', ground: 'black' },
  aki: { print: 'maple', ground: 'orange' },
  fuyu: { print: 'drum', ground: 'black' },
  shuumatsu: { print: 'verandah', ground: 'paper' },
  omoide: { print: 'mirror', ground: 'paper' },
  hanabi: { print: 'fireworks', ground: 'black' },
  saikai: { print: 'sails', ground: 'black' },
};

/** The words whose figure is a share of all the messages. */
const SHARES: ReadonlySet<CoverWordId> = new Set([
  'yoru',
  'asa',
  'haru',
  'natsu',
  'aki',
  'fuyu',
  'shuumatsu',
]);

const PANEL = { y: 850, width: 408, height: 720 };
const SYLLABLE = 190;

/** The figure behind the word, written as its kind asks. */
function figure(ctx: CardContext, found: CoverWord): string {
  const f = formatters(ctx.t);
  if (SHARES.has(found.word)) return f.percent(found.value);
  if (found.word === 'hayai') return f.duration(found.value);
  return f.number(found.value);
}

function model(ctx: CardContext) {
  const found = coverWord(ctx.stats);
  const t = ctx.t.card.cover;
  return {
    id: found.word,
    ...t.words[found.word],
    fact: t.facts[found.word](figure(ctx, found), found.value),
  };
}

export const cover: Card = {
  svg: (ctx) => {
    const t = ctx.t.card.cover;
    const year = yearOf(ctx);
    const m = model(ctx);
    const look = COVER_LOOK[m.id];
    const { field, ink, big } = GROUNDS[look.ground];
    const centre = POSTER.x + PANEL.width / 2;
    const room = PANEL.width - 36;

    const centred = (y: number, value: string, size: number, weight: number, fill = ink) =>
      text(centre, y, value, { size, weight, anchor: 'middle', fill, maxWidth: room });
    const spaced = (y: number, value: string, spacing: number) =>
      text(WIDTH / 2, y, value, {
        size: 40,
        weight: 400,
        spacing,
        anchor: 'middle',
        fill: BLACK,
        maxWidth: 900,
      });
    // Both syllables at one size, that of the wider one.
    const widest = Math.max(...m.parts.map((part) => estimateWidth(part, SYLLABLE, 900)));
    const syllable = Math.min(SYLLABLE, Math.floor((SYLLABLE * room) / widest));
    const [first, second] = t.thanks(year);

    return frame(
      ctx,
      'cover',
      null,
      [
        spaced(196, t.greeting, 22),
        liquid(
          t.title(year.slice(2)),
          { left: POSTER.x, width: POSTER.width, top: 228, rowHeight: 104, gap: 10, rows: 5 },
          ORANGE,
        ),
        box(POSTER.x, PANEL.y, PANEL.width, PANEL.height, field),
        look.ground === 'paper'
          ? `<rect x="${POSTER.x + 5}" y="${PANEL.y + 5}" width="${PANEL.width - 10}" height="${PANEL.height - 10}" fill="none" stroke="${BLACK}" stroke-width="10"/>`
          : '',
        centred(PANEL.y + 58, t.oneWord[0], 40, 400),
        centred(PANEL.y + 106, t.oneWord[1], 40, 400),
        ...m.parts.map((part, i) =>
          // The two stay about the same middle, closer together when they are set smaller.
          centred(PANEL.y + 354 + (i - 0.5) * syllable * 0.89, part, syllable, 900, big),
        ),
        centred(PANEL.y + 510, m.name, 48, 700),
        centred(PANEL.y + 558, m.meaning, 40, 400),
        centred(PANEL.y + 640, m.fact[0], 56, 700),
        centred(PANEL.y + 692, m.fact[1], 40, 400),
        print(look.print, POSTER.x + PANEL.width + 12, PANEL.y, RIGHT - POSTER.x - PANEL.width - 12, PANEL.height),
        spaced(1636, first, 8),
        spaced(1692, second, 8),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = model(ctx);
    return ctx.t.card.cover.alt(yearOf(ctx), ctx.names.me, ctx.names.friend, m.name, m.meaning);
  },
};
