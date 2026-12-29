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

/** A top word said `count` times, all of it by the user and in March. */
export function said(word: string, count: number): NonNullable<RecapStats['topWord']> {
  const byMonth = expected.byMonth.map((_, month) => (month === 2 ? count : 0));
  return { word, count, bySender: { me: count, friend: 0 }, byMonth };
}

/**
 * One pixel standing for each picture a card carries, so that a search for a word never
 * matches base64. It is a real image, so the browser tests can still draw these cards.
 */
export const STAND_IN =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const INLINED = /data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+/g;

/** The hand-worked stats from core, pushed to sizes that strain the layout. */
export const hugeStats: RecapStats = {
  ...expected,
  total: 8_888_888,
  bySender: { me: 8_888_000, friend: 888 },
  byMonth: [888_888, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 999_999],
  activeDays: Array.from({ length: 365 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 0, i + 1)).toISOString().slice(0, 10),
    count: i === 272 ? 888_888 : 1 + (i % 9),
  })),
  busiestDay: { date: '2026-09-30', count: 888_888 },
  longestStreak: { days: 365, from: '2026-01-01', to: '2026-12-31' },
  // Not quite even, so that each of the two has a habit to be known by.
  conversations: { total: 88_888, startedBy: { me: 44_000, friend: 44_888 } },
  replyTime: {
    me: { medianSeconds: 21_540, samples: 99 },
    friend: { medianSeconds: 599, samples: 99 },
  },
  laughs: { me: 888_888, friend: 888_888 },
  topWord: said('достопримечательностями'.repeat(2), 888_888),
  voice: { count: { me: 88_888, friend: 88_888 }, seconds: 5_999_999 },
  stickers: { me: 88_888, friend: 88_888 },
  photos: { me: 88_888, friend: 88_888 },
  words: {
    me: ['достопримечательность', 'internationalisation', 'w'.repeat(24), 'extraordinarily', 'жаным']
      .map((word) => ({ word, count: 888_888 })),
    friend: ['қанағаттандырылмағандықтан', 'ұйымдастырушылық', 'incomprehensible', 'шедевр', 'ok']
      .map((word) => ({ word, count: 888_888 })),
  },
  ownWord: {
    me: { word: 'щ'.repeat(30), count: 88_888 },
    friend: { word: 'misunderstanding', count: 88_888 },
  },
  laughWord: {
    me: { word: 'ах'.repeat(20), count: 9 },
    friend: { word: 'haha'.repeat(8), count: 9 },
  },
  stretches: {
    me: { count: 888_888, longest: 'a'.repeat(60) },
    friend: { count: 88_888, longest: `ур${'а'.repeat(40)}` },
  },
  shouts: { me: 888_888, friend: 1 },
  questions: { me: 88_888, friend: 888_888 },
  night: { me: 888_888, friend: 1 },
  inARow: { me: 888, friend: 777 },
  silence: { hours: 8_760, date: '2026-09-30', brokenBy: 'friend' },
};

export function build(
  overrides: {
    stats?: RecapStats;
    me?: string;
    friend?: string;
    mode?: NameMode;
    nickname?: string;
    demo?: boolean;
    showWords?: boolean;
    showAnswers?: boolean;
  } = {},
) {
  return createCardContext({
    stats: overrides.stats ?? sampleStats,
    me: overrides.me ?? sample.me,
    friend: overrides.friend ?? sample.friend,
    choice: { mode: overrides.mode ?? 'real', nickname: overrides.nickname ?? '' },
    t: en,
    demo: overrides.demo ?? true,
    showWords: overrides.showWords ?? false,
    showAnswers: overrides.showAnswers ?? false,
  });
}

/** Every card's picture and description together: what could ever leave the page. */
export function everything(context: ReturnType<typeof build>, cards = allPages) {
  return cards.map((id) => ({
    id,
    svg: renderCard(id, context).replace(INLINED, STAND_IN),
    alt: describeCard(id, context),
  }));
}
