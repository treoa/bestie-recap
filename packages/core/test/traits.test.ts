import { describe, expect, it } from 'vitest';

import { computeRecap, coverWord, duels, habits, quiz, type RecapStats } from '../src/index.ts';

const empty = computeRecap([], {
  period: { from: '2026-01-01', to: '2027-01-01' },
  timeZone: 'UTC',
});

const both = (me: number, friend: number) => ({ me, friend });
const hours = (counts: Record<number, number>) =>
  empty.byHour.map((_, hour) => counts[hour] ?? 0);
const replies = (me: number, friend: number, samples = 3) => ({
  me: { medianSeconds: me, samples },
  friend: { medianSeconds: friend, samples },
});

/** A hundred messages at noon that stand out in nothing. */
const plain: RecapStats = {
  ...empty,
  total: 100,
  bySender: both(50, 50),
  byHour: hours({ 12: 100 }),
  replyTime: replies(600, 600),
};

describe('the word on the cover', () => {
  it.each([
    ['warai', 12, { laughs: both(8, 4) }],
    ['tsuzuku', 40, { longestStreak: { days: 40, from: 'a', to: 'b' } }],
    ['koe', 5, { voice: { count: both(3, 2), seconds: 1 } }],
    ['yoru', 0.4, { byHour: hours({ 1: 40, 12: 60 }) }],
    ['asa', 0.35, { byHour: hours({ 7: 35, 12: 65 }) }],
    // The slower of the two decides.
    ['hayai', 90, { replyTime: replies(30, 90) }],
    // A day of 200 where the average day that had any message held 10.
    [
      'hanabi',
      200,
      {
        total: 1000,
        busiestDay: { date: 'a', count: 200 },
        activeDays: Array.from({ length: 100 }, () => ({ date: 'a', count: 10 })),
      },
    ],
    ['saikai', 16, { silence: { hours: 400, date: 'a', brokenBy: 'me' as const } }],
    ['omoide', 35, { photos: both(20, 15) }],
    ['haru', 0.4, { byMonth: [10, 10, 15, 15, 10, 10, 10, 4, 4, 4, 4, 4] }],
    ['natsu', 0.4, { byMonth: [10, 10, 4, 4, 4, 10, 15, 15, 10, 10, 4, 4] }],
    ['aki', 0.4, { byMonth: [4, 4, 4, 4, 4, 10, 10, 10, 15, 15, 10, 10] }],
    // January and February are the same winter as December.
    ['fuyu', 0.4, { byMonth: [15, 15, 10, 10, 10, 4, 4, 4, 4, 4, 10, 10] }],
    ['shuumatsu', 0.5, { byWeekday: [10, 10, 10, 10, 10, 25, 25] }],
  ])('is %s when that stands out', (word, value, extra) => {
    expect(coverWord({ ...plain, ...extra })).toEqual({ word, value });
  });

  it('is the one furthest past its own line', () => {
    // Laughs just past their line, night well past its own.
    const stats = { ...plain, laughs: both(5, 1), byHour: hours({ 23: 50, 12: 50 }) };
    expect(coverWord(stats).word).toBe('yoru');
  });

  it('is the rarer one when both are well past their lines', () => {
    // Laughs at eight times their line and a year-long streak do not bury a loud summer.
    const stats = {
      ...plain,
      laughs: both(20, 20),
      longestStreak: { days: 365, from: 'a', to: 'b' },
      byMonth: [4, 4, 4, 4, 4, 20, 20, 20, 5, 5, 5, 5],
    };
    expect(coverWord(stats)).toEqual({ word: 'natsu', value: 0.6 });
  });

  it('is no season or weekend for a year spread evenly', () => {
    const even = {
      ...plain,
      total: 840,
      byHour: plain.byHour.map(() => 35),
      byMonth: plain.byMonth.map(() => 70),
      byWeekday: plain.byWeekday.map(() => 120),
    };
    expect(coverWord(even).word).toBe('tomo');
  });

  it('is not earned by one voice note, a few laughs or one reply', () => {
    const few = { ...plain, total: 20, byHour: hours({ 12: 20 }) };
    expect(coverWord({ ...few, voice: { count: both(1, 0), seconds: 5 } }).word).toBe('tomo');
    expect(coverWord({ ...few, laughs: both(9, 0) }).word).toBe('tomo');
    expect(coverWord({ ...few, replyTime: replies(10, 60, 1) }).word).toBe('tomo');
  });

  it('is not night or morning for a chat spread evenly over the day', () => {
    const flat = { ...plain, total: 240, byHour: plain.byHour.map(() => 10) };
    expect(coverWord(flat).word).toBe('tomo');
  });

  it('is friend when nothing stands out, or there is too little to tell', () => {
    expect(coverWord(plain)).toEqual({ word: 'tomo', value: 100 });
    expect(coverWord({ ...plain, total: 19, laughs: both(19, 0) }).word).toBe('tomo');
    expect(coverWord(empty)).toEqual({ word: 'tomo', value: 0 });
  });
});

describe('a habit each', () => {
  const lively: RecapStats = {
    ...plain,
    bySender: both(60, 40),
    conversations: { total: 20, startedBy: both(4, 16) },
  };

  it('goes to whoever does it more, by the widest lead', () => {
    expect(habits(lively)).toEqual({
      me: { habit: 'oshaberi', value: 60 },
      friend: { habit: 'iidashippe', value: 16 },
    });
  });

  it('is never given for doing less than the other', () => {
    // The friend is behind in everything, so there is no card rather than a false one.
    expect(habits({ ...plain, bySender: both(60, 40) })).toBeNull();
  });

  it('calls a reply quick only when it is quick, not merely quicker', () => {
    const slow = { ...plain, bySender: both(60, 40), replyTime: replies(9000, 301) };
    expect(habits(slow)).toBeNull();
    const quick = { ...slow, replyTime: replies(9000, 300) };
    expect(habits(quick)?.friend).toEqual({ habit: 'sokuresu', value: 300 });
    expect(habits({ ...quick, replyTime: replies(9000, 300, 2) })).toBeNull();
  });

  it('copes with one side never having done a thing', () => {
    const stats = { ...plain, bySender: both(100, 0), photos: both(0, 7), replyTime: { me: null, friend: null } };
    expect(habits(stats)).toEqual({
      me: { habit: 'oshaberi', value: 100 },
      friend: { habit: 'shashinka', value: 7 },
    });
  });
});

describe('head to head', () => {
  const stats: RecapStats = {
    ...plain,
    bySender: both(60, 40),
    night: both(2, 9),
    inARow: both(4, 4),
    questions: both(30, 12),
    shouts: both(4, 0),
    replyTime: replies(40, 90),
  };

  it('lists only what has a clear winner and enough behind it', () => {
    // Runs are level and four shouts are too few.
    expect(duels(stats).map(({ id, winner }) => [id, winner])).toEqual([
      ['messages', 'me'],
      ['replies', 'me'],
      ['night', 'friend'],
      ['questions', 'me'],
    ]);
  });

  it('asks only what an earlier page has not told', () => {
    expect(quiz(stats).map((duel) => duel.id)).toEqual(['night', 'questions']);
  });

  it('says nothing about a thin chat', () => {
    expect(duels({ ...stats, total: 19 })).toEqual([]);
  });
});
