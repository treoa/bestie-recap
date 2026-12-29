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

const days = (active: number): Partial<RecapStats> => ({
  activeDays: Array.from({ length: active }, (_, i) => ({ date: String(i), count: 1 })),
});
const word = (count: number): Partial<RecapStats> => ({
  topWord: { word: 'w', count, bySender: { me: count, friend: 0 }, byMonth: months(1) },
});
/** One has sent a message more, the other has sent enough stickers to be known for it. */
const habitual = (total: number, stickers: number): Partial<RecapStats> => ({
  total,
  bySender: { me: 11, friend: 10 },
  stickers: { me: 0, friend: stickers },
});

const silent = (hours: number): Partial<RecapStats> => ({
  silence: { hours, date: 'd', brokenBy: 'me' },
});
/** Twenty messages split unevenly, started unevenly, with `ahead` more things to compare. */
const contest = (ahead: number): Partial<RecapStats> => ({
  total: 20,
  bySender: { me: 11, friend: 9 },
  conversations: { total: 9, startedBy: { me: 6, friend: 3 } },
  ...(ahead > 0 && { night: { me: 6, friend: 0 } }),
  ...(ahead > 1 && { questions: { me: 12, friend: 0 } }),
  ...(ahead > 2 && { shouts: { me: 7, friend: 0 } }),
});
const lists = (words: number, uses: number): Partial<RecapStats> => {
  const list = Array.from({ length: words }, (_, i) => ({ word: `w${i}`, count: uses }));
  return { words: { me: list, friend: list } };
};
const drawn = (me: string | null, friend: string | null): Partial<RecapStats> => ({
  stretches: { me: { count: 1, longest: me }, friend: { count: 1, longest: friend } },
});

const cases: [CardId, Partial<RecapStats>, Partial<RecapStats>][] = [
  ['firstMessage', { total: 1 }, { total: 0 }],
  ['totals', { total: 1 }, { total: 0 }],
  ['days', days(5), days(4)],
  ['habits', habitual(20, 10), habitual(19, 10)],
  ['habits', habitual(21, 10), habitual(21, 9)],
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
  ['topWord', word(5), word(4)],
  [
    'voice',
    { voice: { count: { me: 2, friend: 1 }, seconds: 9 } },
    { voice: { count: { me: 1, friend: 1 }, seconds: 9 } },
  ],
  ['media', media(2, 1), media(1, 1)],
  ['silence', silent(48), silent(47)],
  ['quiz', contest(3), contest(2)],
  // Messages and chats started make two more.
  ['versus', contest(2), contest(1)],
  ['words', lists(3, 3), lists(3, 2)],
  ['stretch', drawn('nooo', 'yesss'), drawn('nooo', null)],
];

describe('card thresholds', () => {
  it.each(cases)('%s appears at its minimum and not below', (card, enough, thin) => {
    expect(availableCards({ ...empty, ...enough })).toContain(card);
    expect(availableCards({ ...empty, ...thin })).not.toContain(card);
  });
});
