// The layout every page shares: paper, year and name at the top, framed poster, page tag, both
// names and grain.

import { box, grain } from './art.ts';
import type { CardContext } from './context.ts';
import { storyPages, type StoryPage } from './pages.ts';
import { CONTENT_WIDTH, HEIGHT, MARGIN, WIDE, WIDTH, estimateWidth, fitText, japanese, text } from './svg.ts';
import { BLACK, GREY, LARGE_TEXT, ORANGE, PAPER, WHITE, type Theme } from './theme.ts';

export const yearOf = (ctx: CardContext) => ctx.stats.period.from.slice(0, 4);

export const POSTER = { x: 66, y: 168, width: 948, height: 1536 };
export const RIGHT = POSTER.x + POSTER.width;
export const BOTTOM = POSTER.y + POSTER.height;

/** A slanted label with bold text. `left` is its lower left corner. */
const TAG_LEAN = 22;
const tagWidth = (label: string) => Math.ceil(estimateWidth(label, 40, WIDE, 2)) + 40;

function tag(left: number, top: number, label: string, fill: string, ink: string) {
  const height = 72;
  const lean = TAG_LEAN;
  const width = tagWidth(label);
  return (
    `<path d="M${left + lean} ${top}H${left + width + lean}L${left + width} ${top + height}H${left}Z" fill="${fill}"/>` +
    text(left + lean + width / 2, top + 51, label, {
      size: 40,
      weight: WIDE,
      spacing: 2,
      slant: 10,
      anchor: 'middle',
      fill: ink,
    })
  );
}

/** The names are below the poster, so they can be wider than its content. */
export const FOOTER_WIDTH = 960;
const NAME_SPACING = 3;

/**
 * Both names on one lower-case line. Shrink first so two normal names fit; at the minimum size a
 * short name gives its spare room to the long one.
 */
function footerNames(ctx: CardContext): string {
  const me = ctx.names.me.toLowerCase();
  const friend = ctx.names.friend.toLowerCase();
  const wanted = (value: string, size: number) => estimateWidth(value, size, 400, NAME_SPACING);
  const whole = wanted(ctx.t.card.names(me, friend), 48);
  const size = whole <= FOOTER_WIDTH ? 48 : Math.max(40, Math.floor((48 * FOOTER_WIDTH) / whole));
  const room = FOOTER_WIDTH - wanted(ctx.t.card.names('', ''), size);
  const half = room / 2;
  const meRoom = Math.max(half, room - wanted(friend, size));
  const friendRoom = Math.max(half, room - Math.min(wanted(me, size), meRoom));
  const cut = (value: string, width: number) =>
    fitText(value, width, size, size, 400, NAME_SPACING).value;
  return text(WIDTH / 2, 1868, ctx.t.card.names(cut(me, meRoom), cut(friend, friendRoom)), {
    size,
    weight: 400,
    spacing: NAME_SPACING,
    anchor: 'middle',
    fill: BLACK,
    maxWidth: FOOTER_WIDTH,
  });
}

/** The kanji shown next to each page's title. */
const KANJI_OF: Partial<Record<StoryPage, string>> = {
  firstMessage: '初',
  totals: '話',
  months: '月',
  rhythm: '時',
  starters: '先',
  replyTime: '返',
  quiz: '問',
  versus: '対',
  emojis: '顔',
  words: '語',
  stretch: '叫',
  voice: '声',
  media: '写',
};

/** Printed like an old magazine: a solid colour with a slightly offset outline. */
function character(page: StoryPage, theme: Theme): string {
  const kanji = KANJI_OF[page];
  if (!kanji) return '';
  const fill = theme.name === 'orange' ? BLACK : ORANGE;
  const stroke = theme.name === 'paper' ? BLACK : WHITE;
  const x = RIGHT - 150;
  return (
    japanese(x + 11, 449, kanji, { size: 220, stroke, strokeWidth: 3 }) +
    japanese(x, 438, kanji, { size: 220, fill })
  );
}

/** Text running down both edges, like a magazine spine. */
function margins(): string {
  const style = { size: 30, fill: BLACK, vertical: true } as const;
  return japanese(28, 240, '二人の一年', style) + japanese(WIDTH - 28, 1300, '今年もありがとう', style);
}

/**
 * Builds a whole page. With a theme the body goes on a framed poster, otherwise straight onto the
 * paper.
 */
export function frame(ctx: CardContext, page: StoryPage, theme: Theme | null, body: string): string {
  const { x, y, width, height } = POSTER;
  const number = storyPages(ctx.stats).indexOf(page) + 1;
  const year = yearOf(ctx);
  const poster = theme
    ? box(x - 10, y - 10, width + 20, height + 20, theme.edge) +
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" fill="${theme.field}" data-theme="${theme.name}"/>` +
      `<g clip-path="url(#poster)">${character(page, theme)}${body}</g>`
    : body;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">`,
    `<defs>${grain()}<clipPath id="poster"><rect x="${x}" y="${y}" width="${width}" height="${height}"/></clipPath></defs>`,
    box(0, 0, WIDTH, HEIGHT, PAPER),
    text(x, 82, year.slice(0, 2), { size: 40, weight: WIDE, fill: BLACK }),
    text(x, 124, year.slice(2), { size: 40, weight: WIDE, fill: BLACK }),
    margins(),
    tag(RIGHT - TAG_LEAN - tagWidth(ctx.t.card.brand), 62, ctx.t.card.brand, BLACK, WHITE),
    poster,
    // The cover has no page number.
    number > 1 ? tag(x, 1742, ctx.t.card.page(number), ORANGE, BLACK) : '',
    ctx.demo
      ? text(RIGHT, 1794, ctx.t.card.demoFooter, {
          size: 40,
          weight: 400,
          anchor: 'end',
          fill: GREY,
          maxWidth: 640,
        })
      : '',
    footerNames(ctx),
    `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#grain)"/>`,
    '</svg>',
  ].join('');
}

const FIGURE_WIDTH = 360;

export interface Head {
  title: string;
  /** The page's number, opposite the title. */
  figure?: string;
  /** Under the number: what it counts, then a highlighted date or name. */
  caption?: string;
  note?: string;
}

/** The heading, e.g. "./Saturday." with the day's number opposite. */
export function head(theme: Theme, { title, figure, caption, note }: Head): string {
  const baseline = 376;
  const edge = WIDTH - MARGIN;
  const whole = figure ? fitText(figure, FIGURE_WIDTH, 130, 72, WIDE) : null;
  const taken = whole ? estimateWidth(whole.value, whole.size, WIDE) + 32 : 0;
  // Goes under the number if there is one, otherwise under the title.
  const under = (y: number, value: string, weight: number, fill: string) =>
    text(figure ? edge : MARGIN, y, value, {
      size: 40,
      weight,
      anchor: figure ? 'end' : 'start',
      fill,
      maxWidth: CONTENT_WIDTH,
    });
  return [
    text(MARGIN, baseline, `./${title}.`, {
      size: 88,
      weight: 700,
      fill: theme.title,
      highlight: { at: 2, fill: theme.first },
      maxWidth: CONTENT_WIDTH - taken,
      minSize: LARGE_TEXT,
    }),
    whole
      ? text(edge, baseline, whole.value, {
          size: whole.size,
          weight: WIDE,
          anchor: 'end',
          fill: theme.title,
        })
      : '',
    caption ? under(436, caption, 400, theme.ink) : '',
    // Only use orange for small text on backgrounds where it has enough contrast.
    note ? under(490, note, 700, theme.name === 'black' ? theme.accent : theme.ink) : '',
  ].join('');
}

/** Centred text that shrinks to fit the poster. */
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

/** A large name. Very long names are cut rather than shrunk to tiny text. */
export function heroName(y: number, value: string, size: number, fill: string): string {
  return line(y, value, size, fill, WIDE, CONTENT_WIDTH, 72);
}

/**
 * A huge word running up the right edge and off the card. Decoration only: pass month names, never
 * anything from the chat.
 */
export function sideWord(value: string, fill: string): string {
  const x = RIGHT + 34;
  const y = 990;
  const word = text(x, y, value.toLowerCase(), {
    size: 250,
    weight: 700,
    anchor: 'middle',
    fill,
    maxWidth: 880,
    decor: true,
  });
  return `<g transform="rotate(-90 ${x} ${y})">${word}</g>`;
}
