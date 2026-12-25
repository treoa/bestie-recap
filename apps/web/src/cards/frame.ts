// What every card shares: background, lights, brand, demo stamp and the two names.

import { garland, mandarin, snow } from './art.ts';
import type { CardContext } from './context.ts';
import { CONTENT_WIDTH, HEIGHT, MARGIN, WIDTH, estimateWidth, fitText, text } from './svg.ts';
import type { Theme } from './theme.ts';

export const yearOf = (ctx: CardContext) => ctx.stats.period.from.slice(0, 4);

export function kicker(theme: Theme, value: string): string {
  return text(WIDTH / 2, 390, value, {
    size: 76,
    fill: theme.accent,
    family: 'serif',
    italic: true,
    weight: 700,
    anchor: 'middle',
    maxWidth: CONTENT_WIDTH,
  });
}

/** Centred text that shrinks to the card's width. Most lines on a card are one of these. */
export function line(
  y: number,
  value: string,
  size: number,
  fill: string,
  weight = 500,
  maxWidth = CONTENT_WIDTH,
  minSize = 40,
): string {
  return text(WIDTH / 2, y, value, { size, fill, weight, anchor: 'middle', maxWidth, minSize });
}

/** A name set large. Past a point a very long one is cut, so it never turns into fine print. */
export function heroName(y: number, value: string, size: number, fill: string): string {
  return line(y, value, size, fill, 800, CONTENT_WIDTH, 72);
}

function demoStamp(ctx: CardContext, theme: Theme): string {
  const label = ctx.t.card.demoStamp;
  const width = Math.ceil(estimateWidth(label, 44, 800, 4)) + 56;
  const x = WIDTH - MARGIN - width;
  return `<rect x="${x}" y="192" width="${width}" height="76" rx="38" fill="${theme.ink}"/>${text(
    x + width / 2 + 2,
    250,
    label,
    { size: 44, weight: 800, spacing: 4, anchor: 'middle', fill: theme.bg[0] },
  )}`;
}

/**
 * Both names share one line. A short name leaves its unused room to the long one, so
 * only genuinely long pairs get cut.
 */
function footerNames(ctx: CardContext): string {
  const { me, friend } = ctx.names;
  const size = 52;
  const room = CONTENT_WIDTH - estimateWidth(ctx.t.card.names('', ''), size, 700);
  const wanted = (name: string) => estimateWidth(name, size, 700);
  const half = room / 2;
  const meRoom = Math.max(half, room - wanted(friend));
  const friendRoom = Math.max(half, room - Math.min(wanted(me), meRoom));
  return ctx.t.card.names(
    fitText(me, meRoom, size, size, 700).value,
    fitText(friend, friendRoom, size, size, 700).value,
  );
}

export function frame(ctx: CardContext, theme: Theme, seed: number, body: string): string {
  const [top, bottom] = theme.bg;
  const brand = ctx.t.card.brand(yearOf(ctx));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>`,
    snow(seed, theme.snow.fill, theme.snow.opacity),
    garland(theme.ink, theme.bulbs),
    mandarin(MARGIN + 30, 236, 30, -8),
    text(MARGIN + 80, 248, brand, {
      size: 44,
      weight: 700,
      fill: theme.ink,
      maxWidth: ctx.demo ? 560 : CONTENT_WIDTH - 80,
    }),
    ctx.demo ? demoStamp(ctx, theme) : '',
    body,
    `<path d="M${WIDTH / 2 - 70} 1726H${WIDTH / 2 + 70}" stroke="${theme.line}" stroke-width="6" stroke-linecap="round"/>`,
    line(1796, footerNames(ctx), 52, theme.ink, 700),
    ctx.demo ? line(1858, ctx.t.card.demoFooter, 40, theme.soft) : '',
    '</svg>',
  ].join('');
}
