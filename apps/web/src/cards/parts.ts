// Pieces used by more than one card.

import { CONTENT_WIDTH, MARGIN, WIDTH, estimateWidth, round, text } from './svg.ts';
import type { CardContext } from './context.ts';
import type { Theme } from './theme.ts';
import { formatters } from '../i18n/format.ts';

export interface Card {
  svg: (ctx: CardContext) => string;
  /** Says what the picture says, from the same values, so it can never reveal more. */
  alt: (ctx: CardContext) => string;
}

/** Stats are nullable; availableCards() is what promises a card has its data. */
export function need<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`card drawn without ${what}`);
  return value;
}

/** Two percentages that always add up to 100. */
export function shares(ctx: CardContext, me: number, friend: number) {
  const f = formatters(ctx.t);
  const total = me + friend;
  const mePercent = total === 0 ? 0 : Math.round((me / total) * 100);
  return {
    me: f.percent(mePercent / 100),
    friend: f.percent(total === 0 ? 0 : (100 - mePercent) / 100),
  };
}

/** One whole split between the two people. A part of zero draws nothing. */
export function splitBar(
  ctx: CardContext,
  theme: Theme,
  y: number,
  me: number,
  friend: number,
): string {
  const height = 130;
  const gap = me > 0 && friend > 0 ? 8 : 0;
  const total = me + friend;
  if (total === 0) return '';
  const room = CONTENT_WIDTH - gap;
  // Someone who wrote a handful of messages against thousands still gets a visible sliver.
  const sliver = 24;
  const exact = (room * me) / total;
  const meWidth = round(
    me === 0 || friend === 0 ? exact : Math.min(Math.max(exact, sliver), room - sliver),
  );
  const percent = shares(ctx, me, friend);

  const part = (x: number, width: number, fill: string, ink: string, label: string) => {
    if (width <= 0) return '';
    const fits = width >= 170;
    return (
      `<rect x="${round(x)}" y="${y}" width="${round(width)}" height="${height}" fill="${fill}"/>` +
      (fits
        ? text(round(x + width / 2), y + 84, label, {
            size: 56,
            weight: 900,
            anchor: 'middle',
            fill: ink,
          })
        : '')
    );
  };

  return (
    part(MARGIN, meWidth, theme.me, theme.onMe, percent.me) +
    part(MARGIN + meWidth + gap, room - meWidth, theme.friend, theme.onFriend, percent.friend)
  );
}

/** A legend row: colour swatch, name, and the value at the far edge. */
export function legendRow(
  theme: Theme,
  y: number,
  color: string,
  name: string,
  value: string,
): string {
  // The name gets whatever the figure leaves.
  const room = CONTENT_WIDTH - 74 - Math.min(250, estimateWidth(value, 56, 900)) - 32;
  return [
    `<rect x="${MARGIN}" y="${y - 44}" width="48" height="48" fill="${color}"/>`,
    text(MARGIN + 74, y, name, {
      size: 56,
      fill: theme.ink,
      maxWidth: room,
      minSize: 40,
    }),
    text(WIDTH - MARGIN, y, value, {
      size: 56,
      weight: 900,
      fill: theme.ink,
      anchor: 'end',
      maxWidth: 250,
    }),
  ].join('');
}
