// "You two": one Japanese word for each, from what each of them does more than the other.

import { habits, type Habit, type Sender } from '@bestie/core';
import { formatters } from '../i18n/format.ts';
import { box, wedge } from './art.ts';
import type { CardContext } from './context.ts';
import { BOTTOM, POSTER, frame, head, line } from './frame.ts';
import { need, type Card } from './parts.ts';
import { CONTENT_WIDTH, MARGIN, text } from './svg.ts';
import { BLACK, ORANGE, WHITE, themes } from './theme.ts';

/** Where the black half begins. */
const SPLIT = 1060;

function person(ctx: CardContext, who: Sender, found: Habit) {
  const f = formatters(ctx.t);
  const item = ctx.t.card.habits.items[found.habit];
  const value = found.habit === 'sokuresu' ? f.duration(found.value) : f.number(found.value);
  return {
    name: ctx.names[who],
    word: item.word,
    meaning: item.meaning,
    reason: item.reason(value),
  };
}

function model(ctx: CardContext) {
  const found = need(habits(ctx.stats), 'a habit each');
  return { me: person(ctx, 'me', found.me), friend: person(ctx, 'friend', found.friend) };
}

export const habitsCard: Card = {
  svg: (ctx) => {
    const theme = themes.orange;
    const m = model(ctx);
    const t = ctx.t.card.habits;
    const block = (who: ReturnType<typeof person>, top: number, ink: string, loud: string) => {
      const row = (y: number, value: string, size: number, weight: number, fill: string) =>
        text(MARGIN, y, value, { size, weight, fill, maxWidth: CONTENT_WIDTH });
      return (
        text(MARGIN, top, who.name.toLowerCase(), {
          size: 48,
          weight: 400,
          spacing: 6,
          fill: ink,
          maxWidth: CONTENT_WIDTH,
        }) +
        row(top + 172, who.word, 164, 900, loud) +
        row(top + 252, who.meaning, 48, 700, ink) +
        row(top + 312, who.reason, 40, 400, ink)
      );
    };
    return frame(
      ctx,
      'habits',
      theme,
      [
        box(POSTER.x, SPLIT, POSTER.width, BOTTOM - SPLIT, BLACK),
        head(theme, { title: t.title, caption: t.subtitle }),
        wedge(850, 560, 920, 500, 13, BLACK),
        wedge(866, 600, 956, 580, 13, WHITE),
        wedge(230, SPLIT, 130, SPLIT + 50, 16, ORANGE),
        block(m.me, 590, BLACK, WHITE),
        block(m.friend, 1210, WHITE, ORANGE),
        line(1664, t.footnote, 40, '#cfc8bc', 400),
      ].join(''),
    );
  },
  alt: (ctx) => {
    const m = model(ctx);
    const t = ctx.t.card.habits;
    const say = (p: ReturnType<typeof person>) =>
      t.personAlt(p.name, p.word, p.meaning, p.reason);
    return t.alt(say(m.me), say(m.friend));
  },
};
