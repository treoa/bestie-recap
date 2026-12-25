import { availableCards, computeRecap, type CardId, type RecapStats } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';
import { expected } from '../../../packages/core/test/fixture.ts';
import {
  createCardContext,
  describeCard,
  renderCard,
  storyPages,
  type NameMode,
  type StoryPage,
} from '../src/cards/index.ts';
import { en } from '../src/i18n/en.ts';

export const sample = createSampleChat();
export const sampleStats = computeRecap(sample.messages, {
  period: sample.period,
  timeZone: sample.timeZone,
});
export const allCards: CardId[] = availableCards(sampleStats);
export const allPages: StoryPage[] = storyPages(sampleStats);

/** Whether the picture draws exactly this string, as outlines or as SVG text. */
export const shows = (svg: string, value: string) =>
  svg.includes(`data-text="${value}"`) || svg.includes(`>${value}</text>`);

/** The hand-worked stats from core, pushed to sizes that strain the layout. */
export const hugeStats: RecapStats = {
  ...expected,
  total: 8_888_888,
  bySender: { me: 8_888_000, friend: 888 },
  byMonth: [888_888, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 999_999],
  busiestDay: { date: '2026-09-30', count: 888_888 },
  longestStreak: { days: 365, from: '2026-01-01', to: '2026-12-31' },
  conversations: { total: 88_888, startedBy: { me: 44_444, friend: 44_444 } },
  replyTime: {
    me: { medianSeconds: 21_540, samples: 99 },
    friend: { medianSeconds: 599, samples: 99 },
  },
  topWord: { word: 'достопримечательностями'.repeat(2), count: 888_888 },
  voice: { count: { me: 88_888, friend: 88_888 }, seconds: 5_999_999 },
  stickers: { me: 88_888, friend: 88_888 },
  photos: { me: 88_888, friend: 88_888 },
};

export function build(
  overrides: {
    stats?: RecapStats;
    me?: string;
    friend?: string;
    mode?: NameMode;
    nickname?: string;
    demo?: boolean;
    showTopWord?: boolean;
  } = {},
) {
  return createCardContext({
    stats: overrides.stats ?? sampleStats,
    me: overrides.me ?? sample.me,
    friend: overrides.friend ?? sample.friend,
    choice: { mode: overrides.mode ?? 'real', nickname: overrides.nickname ?? '' },
    t: en,
    demo: overrides.demo ?? true,
    showTopWord: overrides.showTopWord ?? false,
  });
}

/** Every card's picture and description together: what could ever leave the page. */
export function everything(context: ReturnType<typeof build>, cards = allPages) {
  return cards.map((id) => ({
    id,
    svg: renderCard(id, context),
    alt: describeCard(id, context),
  }));
}
