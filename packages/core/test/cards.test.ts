import { describe, expect, it } from 'vitest';

import { availableCards, computeRecap, type CardId, type RecapStats } from '../src/index.ts';

const empty = computeRecap([], {
  period: { from: '2026-01-01', to: '2027-01-01' },
  timeZone: 'UTC',
});

const months = (active: number): number[] => empty.byMonth.map((_, i) => (i < active ? 1 : 0));
const replies = (me: number, friend: number): Partial<RecapStats> => ({
  replyTime: {
    me: { medianSeconds: 1, samples: me },
    friend: { medianSeconds: 1, samples: friend },
  },
});
const emojis = (...counts: number[]): Partial<RecapStats> => ({
  topEmojis: { overall: counts.map((count) => ({ emoji: '🎉', count })), me: [], friend: [] },
});
const media = (stickers: number, photos: number): Partial<RecapStats> => ({
  stickers: { me: stickers, friend: 0 },
  photos: { me: 0, friend: photos },
});

const cases: [CardId, Partial<RecapStats>, Partial<RecapStats>][] = [
  ['firstMessage', { total: 1 }, { total: 0 }],
  ['totals', { total: 1 }, { total: 0 }],
  ['months', { byMonth: months(2) }, { byMonth: months(1) }],
  ['busiestDay', { busiestDay: { date: 'd', count: 5 } }, { busiestDay: { date: 'd', count: 4 } }],
  [
    'streak',
    { longestStreak: { days: 3, from: 'a', to: 'b' } },
    { longestStreak: { days: 2, from: 'a', to: 'b' } },
  ],
  ['rhythm', { total: 20 }, { total: 19 }],
  ['latestNight', { latestNight: { timestamp: 0, date: 'd', time: 't', sender: 'me' } }, {}],
  [
    'starters',
    { conversations: { total: 5, startedBy: { me: 5, friend: 0 } } },
    { conversations: { total: 4, startedBy: { me: 4, friend: 0 } } },
  ],
  ['replyTime', replies(3, 3), replies(3, 2)],
  ['replyTime', replies(3, 3), replies(2, 3)],
  ['emojis', emojis(3, 2), emojis(3, 1)],
  ['topWord', { topWord: { word: 'w', count: 5 } }, { topWord: { word: 'w', count: 4 } }],
  [
    'voice',
    { voice: { count: { me: 2, friend: 1 }, seconds: 9 } },
    { voice: { count: { me: 1, friend: 1 }, seconds: 9 } },
  ],
  ['media', media(2, 1), media(1, 1)],
];

describe('card thresholds', () => {
  it.each(cases)('%s appears at its minimum and not below', (card, enough, thin) => {
    expect(availableCards({ ...empty, ...enough })).toContain(card);
    expect(availableCards({ ...empty, ...thin })).not.toContain(card);
  });
});
