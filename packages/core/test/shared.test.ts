import { describe, expect, it } from 'vitest';

import {
  SHARED_FIELDS,
  computeRecap,
  readSharedNumbers,
  sharedNumbers,
  type RecapStats,
} from '../src/index.ts';

const empty = computeRecap([], {
  period: { from: '2026-01-01', to: '2027-01-01' },
  timeZone: 'UTC',
});

const stats: RecapStats = {
  ...empty,
  total: 12_345,
  activeDays: Array.from({ length: 217 }, () => ({ date: '2026-03-01', count: 1 })),
  longestStreak: { days: 67, from: '2026-03-01', to: '2026-05-06' },
  conversations: { total: 88, startedBy: { me: 80, friend: 8 } },
  replyTime: {
    me: { medianSeconds: 41, samples: 9 },
    friend: { medianSeconds: 223.5, samples: 9 },
  },
  voice: { count: { me: 7, friend: 1 }, seconds: 4_321 },
  busiestDay: { date: '2026-03-01', count: 345 },
  silence: { hours: 77, date: '2026-04-01', brokenBy: 'me' },
  night: { me: 40, friend: 15 },
  laughs: { me: 900, friend: 101 },
  shouts: { me: 4, friend: 2 },
  questions: { me: 60, friend: 61 },
  byHour: Array.from({ length: 24 }, (_, hour) => (hour === 23 ? 9 : 1)),
  byWeekday: [1, 1, 1, 1, 9, 1, 1],
  byMonth: [1, 1, 9, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  photos: { me: 1_000, friend: 234 },
  stickers: { me: 3, friend: 4 },
  topWord: { word: 'secretword', count: 9, bySender: { me: 9, friend: 0 }, byMonth: [9] },
};

describe('what may be sent for analytics', () => {
  it('is rounded figures for the pair, and nothing else', () => {
    expect(sharedNumbers(stats)).toEqual({
      year: 2026,
      messages: 12_000,
      activeDays: 210,
      streakDays: 60,
      conversations: 80,
      // Halfway between 41 and 223.5 is 132.25.
      replySeconds: 130,
      voiceMessages: 0,
      voiceSeconds: 4_300,
      photos: 1_200,
      stickers: 0,
      busiestDayMessages: 340,
      longestSilenceHours: 70,
      nightMessages: 50,
      laughs: 1_000,
      shouts: 0,
      questions: 120,
      busiestHour: 23,
      busiestWeekday: 4,
      busiestMonth: 3,
    });
    expect(Object.keys(sharedNumbers(stats))).toEqual(SHARED_FIELDS);
    expect(JSON.stringify(sharedNumbers(stats))).not.toContain('secretword');
  });

  it('copes with a chat that has nothing to time or count', () => {
    expect(sharedNumbers(empty)).toMatchObject({
      messages: 0,
      streakDays: 0,
      replySeconds: null,
      busiestHour: null,
      busiestMonth: null,
    });
    expect(readSharedNumbers(sharedNumbers(empty))).not.toBeNull();
  });

  it('times no reply when one of them gave too few to time', () => {
    const few = { medianSeconds: 41, samples: 2 };
    const replyTime = { ...stats.replyTime, me: few };
    expect(sharedNumbers({ ...stats, replyTime }).replySeconds).toBeNull();
  });

  it('is accepted back only exactly as made', () => {
    const good = sharedNumbers(stats);
    expect(readSharedNumbers(good)).toEqual(good);
    const missing = Object.fromEntries(Object.entries(good).filter(([key]) => key !== 'year'));
    for (const bad of [
      null,
      [],
      'text',
      missing,
      { ...good, name: 'Aida' },
      { ...missing, extra: 1 },
      { ...good, messages: -1 },
      { ...good, messages: 1.5 },
      { ...good, messages: '12' },
      { ...good, messages: null },
      { ...good, activeDays: 367 },
    ]) {
      expect(readSharedNumbers(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});
