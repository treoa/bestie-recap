// Pure card renderers: CardContext in, SVG string out. No React and no DOM, so the
// bot can draw the same pictures later.

import { cover } from './cover.ts';
import { days, months, replyTime, rhythm, starters } from './charts.ts';
import type { CardContext } from './context.ts';
import { emojis, media, topWord, voice } from './extras.ts';
import { quizCard, silence, stretchCard, versus, wordsCard } from './pairs.ts';
import { habitsCard } from './habits.ts';
import type { StoryPage } from './pages.ts';
import type { Card } from './parts.ts';
import { busiestDay, firstMessage, latestNight, streak, totals } from './story.ts';

const cards: Record<StoryPage, Card> = {
  cover,
  firstMessage,
  totals,
  days,
  months,
  busiestDay,
  streak,
  rhythm,
  latestNight,
  starters,
  replyTime,
  silence,
  quiz: quizCard,
  versus,
  habits: habitsCard,
  emojis,
  topWord,
  words: wordsCard,
  stretch: stretchCard,
  voice,
  media,
};

export function renderCard(id: StoryPage, ctx: CardContext): string {
  return cards[id].svg(ctx);
}

export function describeCard(id: StoryPage, ctx: CardContext): string {
  return cards[id].alt(ctx);
}

export { createCardContext, friendDisplayName } from './context.ts';
export type { CardContext, NameChoice, NameMode } from './context.ts';
export { storyPages } from './pages.ts';
export type { StoryPage } from './pages.ts';
