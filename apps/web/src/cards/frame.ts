// What every page shares: paper, the framed poster, marks, demo tag, page tag and names.

import { arrow, corners, dots, grain, mandarin } from './art.ts';
import type { CardContext } from './context.ts';
import { storyPages, type StoryPage } from './pages.ts';
import { CONTENT_WIDTH, HEIGHT, MARGIN, WIDTH, estimateWidth, fitText, text } from './svg.ts';
import { BLACK, ORANGE, PAPER, WHITE, type Theme } from './theme.ts';

export const yearOf = (ctx: CardContext) => ctx.stats.period.from.slice(0, 4);

/** The poster inside the orange frame. */
export const POSTER = { x: 72, y: 192, width: 936, height: 1496 };

const TITLE_SIZE = 88;

/**
 * "./Your rhythm." at the head of the poster, its first letter picked out. A long title
 * breaks in two rather than shrinking into a caption.
 */
export function title(theme: Theme, value: string): string {
  const whole = `./${value}.`;
  const width = (line: string) => estimateWidth(line, TITLE_SIZE, 900);
  let lines = [whole];
  if (width(whole) > CONTENT_WIDTH) {
    const words = whole.split(' ');
    const breaks = words.slice(1).map((_, i) => {
      return [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')];
    });
    const longest = (pair: string[]) => Math.max(...pair.map(width));
    lines = breaks.sort((a, b) => longest(a) - longest(b))[0] ?? lines;
  }
  return lines
    .map((line, i) =>
      text(MARGIN, 344 + i * 100, line, {
        size: TITLE_SIZE,
        weight: 900,
        fill: theme.ink,
        maxWidth: CONTENT_WIDTH,
        ...(i === 0 ? { highlight: { at: 2, fill: theme.accent } } : {}),
      }),
    )
    .join('');
}

/** Centred text that shrinks to the poster's width. Most lines on a card are one of these. */
export function line(
  y: number,
  value: string,
  size: number,
  fill: string,
  weight = 700,
  maxWidth = CONTENT_WIDTH,
  minSize = 40,
): string {
  return text(WIDTH / 2, y, value, { size, fill, weight, anchor: 'middle', maxWidth, minSize });
}

/** A name set large. Past a point a very long one is cut, so it never turns into fine print. */
export function heroName(y: number, value: string, size: number, fill: string): string {
  return line(y, value, size, fill, 900, CONTENT_WIDTH, 72);
}

/**
 * A giant word running up the right edge of the poster and off it, behind everything
 * else. Ornament only: callers pass month names, never anything from the chat.
 */
export function sideWord(value: string, fill: string): string {
  const x = POSTER.x + POSTER.width + 50;
  const y = 1060;
  const word = text(x, y, value.toUpperCase(), {
    size: 290,
    weight: 900,
    anchor: 'middle',
    fill,
    maxWidth: 1180,
    decor: true,
  });
  return `<g transform="rotate(-90 ${x} ${y})">${word}</g>`;
}

/** Tag lettering is drawn extended. */
const TAG_STRETCH = 1.18;

/** A slanted tag with heavy lettering. `left` is the lower left corner. */
function tag(left: number, top: number, label: string, size: number, fill: string, ink: string) {
  const height = Math.round(size * 1.7);
  const lean = Math.round(height * 0.25);
  const width = Math.ceil(estimateWidth(label, size, 900, 2) * TAG_STRETCH) + size + lean;
  return {
    width: width + lean,
    svg:
      `<path d="M${left + lean} ${top}H${left + width + lean}L${left + width} ${top + height}H${left}Z" fill="${fill}"/>` +
      text(left + lean + width / 2, top + height / 2 + size * 0.35, label, {
        size,
        weight: 900,
        spacing: 2,
        stretch: TAG_STRETCH,
        slant: 10,
        anchor: 'middle',
        fill: ink,
      }),
  };
}

/** The names sit on the paper below the poster, so they may run wider than its contents. */
export const FOOTER_WIDTH = 960;

/**
 * Both names share one line. It shrinks first, so that two ordinary full names stay
 * whole. At the smallest size a short name leaves its unused room to the long one.
 */
function footerNames(ctx: CardContext): string {
  const { me, friend } = ctx.names;
  const whole = estimateWidth(ctx.t.card.names(me, friend), 52, 700);
  const size = whole <= FOOTER_WIDTH ? 52 : Math.max(40, Math.floor((52 * FOOTER_WIDTH) / whole));
  const wanted = (name: string) => estimateWidth(name, size, 700);
  const room = FOOTER_WIDTH - wanted(ctx.t.card.names('', ''));
  const half = room / 2;
  const meRoom = Math.max(half, room - wanted(friend));
  const friendRoom = Math.max(half, room - Math.min(wanted(me), meRoom));
  const names = ctx.t.card.names(
    fitText(me, meRoom, size, size, 700).value,
    fitText(friend, friendRoom, size, size, 700).value,
  );
  return line(1800, names, size, BLACK, 700, FOOTER_WIDTH);
}

export function frame(ctx: CardContext, theme: Theme, page: StoryPage, body: string): string {
  const [top, bottom] = theme.bg;
  const { x, y, width, height } = POSTER;
  const pages = storyPages(ctx.stats);
  const number = pages.indexOf(page) + 1;
  const year = yearOf(ctx);
  // Placed to end clear of the mandarin mark.
  const stamp = tag(700, 66, ctx.t.card.demoStamp, 40, BLACK, WHITE);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>${grain()}<clipPath id="poster"><rect x="${x}" y="${y}" width="${width}" height="${height}"/></clipPath></defs>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>`,
    `<rect x="${x - 24}" y="${y - 24}" width="${width + 48}" height="${height + 48}" fill="${ORANGE}"/>`,
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="url(#bg)"/>`,
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grain)"/>`,
    text(48, 120, `${year.slice(0, 2)}/${year.slice(2)}`, { size: 52, weight: 900, fill: BLACK }),
    text(232, 116, ctx.t.card.brand(year), {
      size: 40,
      fill: BLACK,
      maxWidth: ctx.demo ? 450 : 700,
    }),
    ctx.demo ? stamp.svg : '',
    mandarin(988, 104, 34, -8),
    `<g clip-path="url(#poster)">${body}</g>`,
    corners(x + 22, y + 22, width - 44, height - 44, theme.line),
    dots(740, 236, 5, Math.max(1, Math.ceil((number / Math.max(1, pages.length)) * 5)), theme.ink),
    arrow(892, 222, 28, theme.ink),
    number > 0 ? tag(32, 1650, ctx.t.card.page(number), 44, ORANGE, BLACK).svg : '',
    footerNames(ctx),
    ctx.demo ? line(1864, ctx.t.card.demoFooter, 40, '#3d3833') : '',
    '</svg>',
  ].join('');
}
