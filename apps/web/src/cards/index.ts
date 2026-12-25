// Pure card renderers: CardContext in, SVG string out. No React and no DOM, so the
// bot can draw the same pictures later.

import type { CardId } from '@bestie/core';
import { months, replyTime, rhythm, starters } from './charts.ts';
import type { CardContext } from './context.ts';
import { emojis, media, topWord, voice } from './extras.ts';
import type { Card } from './parts.ts';
import { busiestDay, firstMessage, latestNight, streak, totals } from './story.ts';

const cards: Record<CardId, Card> = {
  firstMessage,
  totals,
  months,
  busiestDay,
  streak,
  rhythm,
  latestNight,
  starters,
  replyTime,
  emojis,
  topWord,
  voice,
  media,
};

export function renderCard(id: CardId, ctx: CardContext): string {
  return cards[id].svg(ctx);
}

export function describeCard(id: CardId, ctx: CardContext): string {
  return cards[id].alt(ctx);
}

export { createCardContext, friendDisplayName } from './context.ts';
export type { CardContext, NameChoice, NameMode } from './context.ts';
