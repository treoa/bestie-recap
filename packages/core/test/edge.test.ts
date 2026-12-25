import { describe, expect, it } from 'vitest';

import {
  availableCards,
  computeRecap,
  createLocalClock,
  createRecap,
  type Message,
  type RecapOptions,
} from '../src/index.ts';
import { at, shuffled } from './helpers.ts';

const almaty: RecapOptions = {
  period: { from: '2026-01-01', to: '2027-01-01' },
  timeZone: 'Asia/Almaty',
};
const london: RecapOptions = { ...almaty, timeZone: 'Europe/London' };
const utc: RecapOptions = { ...almaty, timeZone: 'UTC' };

describe('thin chats', () => {
  it('handles an empty chat', () => {
    const stats = computeRecap([], almaty);
    expect(stats).toEqual({
      period: almaty.period,
      timeZone: 'Asia/Almaty',
      total: 0,
      bySender: { me: 0, friend: 0 },
      byMonth: new Array<number>(12).fill(0),
      byWeekday: new Array<number>(7).fill(0),
      byHour: new Array<number>(24).fill(0),
      firstMessage: null,
      busiestDay: null,
      longestStreak: null,
      conversations: { total: 0, startedBy: { me: 0, friend: 0 } },
      replyTime: { me: null, friend: null },
      latestNight: null,
      topEmojis: { overall: [], me: [], friend: [] },
      topWord: null,
      voice: { count: { me: 0, friend: 0 }, seconds: 0 },
      stickers: { me: 0, friend: 0 },
      photos: { me: 0, friend: 0 },
    });
    expect(availableCards(stats)).toEqual([]);
  });

  it('treats a chat with nothing but context as empty', () => {
    const before = at(1, '2025-06-01T12:00:00Z', 'me', { text: 'coffee 🎉' });
    expect(computeRecap([before], almaty)).toEqual(computeRecap([], almaty));
  });

  it('handles a single message', () => {
    const stats = computeRecap([at(1, '2026-05-05T12:00:00+05:00')], almaty);
    expect(stats.total).toBe(1);
    expect(stats.longestStreak).toEqual({ days: 1, from: '2026-05-05', to: '2026-05-05' });
    expect(stats.conversations).toEqual({ total: 1, startedBy: { me: 1, friend: 0 } });
    expect(availableCards(stats)).toEqual(['firstMessage', 'totals']);
  });

  it('handles a one-sided chat', () => {
    const messages = Array.from({ length: 10 }, (_, i) =>
      at(i, `2026-05-05T12:0${i}:00+05:00`, 'friend'),
    );
    const stats = computeRecap(messages, almaty);
    expect(stats.bySender).toEqual({ me: 0, friend: 10 });
    expect(stats.replyTime).toEqual({ me: null, friend: null });
    expect(stats.conversations.startedBy).toEqual({ me: 0, friend: 1 });
    expect(availableCards(stats)).not.toContain('replyTime');
  });

  it('counts a call like any other message', () => {
    const call = at(1, '2026-05-05T12:00:00Z', 'me', { kind: 'call', durationSeconds: 60 });
    const stats = computeRecap([call], almaty);
    expect(stats.total).toBe(1);
    expect(stats.voice.seconds).toBe(0);
  });
});

describe('period boundaries', () => {
  it.each([
    ['2025-12-31T23:59:59+05:00', 'before-period'],
    ['2026-01-01T00:00:00+05:00', 'counted'],
    ['2026-12-31T23:59:59+05:00', 'counted'],
    ['2027-01-01T00:00:00+05:00', 'after-period'],
  ])('puts %s %s', (iso, result) => {
    expect(createRecap(almaty).add(at(1, iso))).toBe(result);
  });

  it('keeps giving the same answer for a repeat outside the period', () => {
    const recap = createRecap(almaty);
    const before = at(1, '2025-05-05T00:00:00Z');
    const after = at(2, '2027-05-05T00:00:00Z');
    expect([recap.add(before), recap.add(before)]).toEqual(['before-period', 'before-period']);
    expect([recap.add(after), recap.add(after)]).toEqual(['after-period', 'after-period']);
  });

  it('follows the time zone it is given', () => {
    const message = at(1, '2025-12-31T20:00:00Z');
    expect(computeRecap([message], utc).total).toBe(0);
    expect(computeRecap([message], almaty).firstMessage?.date).toBe('2026-01-01');
  });
});

describe('local clock', () => {
  it('rejects an unknown time zone', () => {
    expect(() => createLocalClock('Mars/Olympus_Mons')).toThrow(RangeError);
    expect(() => createRecap({ ...almaty, timeZone: 'Nowhere' })).toThrow(RangeError);
    expect(() => computeRecap([], { ...almaty, timeZone: '' })).toThrow(RangeError);
  });

  it('calls midnight hour 0', () => {
    const local = createLocalClock('Asia/Almaty')(Date.parse('2026-01-01T00:00:00+05:00'));
    expect(local).toEqual({
      date: '2026-01-01',
      year: 2026,
      month: 1,
      day: 1,
      weekday: 3,
      hour: 0,
      minute: 0,
      second: 0,
    });
  });

  it('follows Almaty from +06 to +05 in March 2024', () => {
    const clock = createLocalClock('Asia/Almaty');
    const read = (iso: string) => {
      const { date, hour, minute, second } = clock(Date.parse(iso));
      return [date, hour, minute, second];
    };
    expect(read('2024-02-29T17:59:59Z')).toEqual(['2024-02-29', 23, 59, 59]);
    expect(read('2024-02-29T18:00:00Z')).toEqual(['2024-02-29', 23, 0, 0]);
    expect(read('2024-03-01T19:00:00Z')).toEqual(['2024-03-02', 0, 0, 0]);
  });

  it('skips and repeats hours at a DST change', () => {
    const clock = createLocalClock('Europe/London');
    expect(clock(Date.parse('2026-03-29T00:59:59Z')).hour).toBe(0);
    expect(clock(Date.parse('2026-03-29T01:00:00Z')).hour).toBe(2);
    expect(clock(Date.parse('2026-10-25T00:30:00Z')).hour).toBe(1);
    expect(clock(Date.parse('2026-10-25T01:30:00Z')).hour).toBe(1);
  });
});

describe('streaks', () => {
  it('counts calendar days across a DST change, however far apart the messages are', () => {
    const stats = computeRecap(
      [
        at(1, '2026-03-28T00:10:00Z'),
        at(2, '2026-03-29T23:50:00+01:00'),
        at(3, '2026-03-30T00:05:00+01:00'),
      ],
      london,
    );
    expect(stats.longestStreak).toEqual({ days: 3, from: '2026-03-28', to: '2026-03-30' });
  });

  it('breaks on a missed calendar day even when only 24 hours passed', () => {
    const stats = computeRecap(
      [at(1, '2026-03-28T23:30:00Z'), at(2, '2026-03-30T00:30:00+01:00')],
      london,
    );
    expect(stats.longestStreak?.days).toBe(1);
  });

  it('runs over month ends and breaks ties by the earliest run', () => {
    const stats = computeRecap(
      ['04-30', '05-01', '07-31', '08-01'].map((day, i) => at(i, `2026-${day}T12:00:00Z`)),
      utc,
    );
    expect(stats.longestStreak).toEqual({ days: 2, from: '2026-04-30', to: '2026-05-01' });
    expect(stats.busiestDay).toEqual({ date: '2026-04-30', count: 1 });
  });
});

describe('conversations and replies', () => {
  const opening = at(10, '2026-01-01T01:00:00+05:00', 'me');

  it.each([
    ['2025-12-31T19:00:00+05:00', 1],
    ['2025-12-31T19:00:01+05:00', 0],
  ])('with context at %s counts %i start', (iso, starts) => {
    const context = at(1, iso, 'friend');
    const older = at(2, '2025-12-30T10:00:00+05:00', 'friend');
    // Whatever order they arrive in, only the latest one before the period matters.
    for (const messages of [
      [older, context, opening],
      [opening, context, older],
      [context, older, opening],
    ]) {
      const stats = computeRecap(messages, almaty);
      expect(stats.conversations.total).toBe(starts);
      expect(stats.replyTime).toEqual({ me: null, friend: null });
    }
  });

  it('still times replies inside a conversation carried over from before', () => {
    const stats = computeRecap(
      [
        at(1, '2025-12-31T23:59:00+05:00', 'friend'),
        at(2, '2026-01-01T00:01:00+05:00', 'me'),
        at(3, '2026-01-01T00:02:00+05:00', 'friend'),
      ],
      almaty,
    );
    expect(stats.conversations.total).toBe(0);
    expect(stats.replyTime).toEqual({ me: null, friend: { medianSeconds: 60, samples: 1 } });
  });

  it.each([
    ['2026-05-05T15:59:59Z', 1, { medianSeconds: 21_599, samples: 1 }],
    ['2026-05-05T16:00:00Z', 2, null],
  ])('splits at exactly six hours: %s', (iso, total, friend) => {
    const stats = computeRecap([at(1, '2026-05-05T10:00:00Z'), at(2, iso, 'friend')], utc);
    expect(stats.conversations.total).toBe(total);
    expect(stats.replyTime.friend).toEqual(friend);
  });

  it('takes the mean of the two middle values, which may be a fraction', () => {
    const stats = computeRecap(
      [
        at(1, '2026-05-05T10:00:00Z', 'me'),
        at(2, '2026-05-05T10:00:01Z', 'friend'),
        at(3, '2026-05-05T10:01:00Z', 'me'),
        at(4, '2026-05-05T10:01:02Z', 'friend'),
      ],
      utc,
    );
    expect(stats.replyTime.friend).toEqual({ medianSeconds: 1.5, samples: 2 });
  });

  it('orders messages sent in the same second by id', () => {
    const second = '2026-05-05T10:00:00Z';
    const messages = [
      at(1, second, 'friend'),
      at(2, second, 'me'),
      at(3, second, 'me'),
      at(4, second, 'friend'),
    ];
    const stats = computeRecap(messages, utc);
    expect(stats.firstMessage?.sender).toBe('friend');
    expect(stats.replyTime).toEqual({
      me: { medianSeconds: 0, samples: 1 },
      friend: { medianSeconds: 0, samples: 1 },
    });
    for (const seed of [1, 2, 3, 4, 5]) {
      expect(computeRecap(shuffled(messages, seed), utc)).toEqual(stats);
    }
  });
});

describe('latest night', () => {
  const night = (...isos: string[]) =>
    computeRecap(
      isos.map((iso, i) => at(i, iso)),
      utc,
    ).latestNight;

  it('is the clock time closest to 05:00, on any date', () => {
    expect(night('2026-09-09T00:00:00Z', '2026-02-02T04:59:59Z', '2026-03-03T03:00:00Z')).toEqual({
      timestamp: Date.parse('2026-02-02T04:59:59Z'),
      date: '2026-02-02',
      time: '04:59',
      sender: 'me',
    });
  });

  it('ends at 05:00 and starts at midnight', () => {
    expect(night('2026-02-02T05:00:00Z', '2026-02-02T23:59:59Z')).toBeNull();
    expect(night('2026-02-02T00:00:00Z')?.time).toBe('00:00');
  });

  it('breaks a tie by the earliest date', () => {
    expect(night('2026-09-09T03:00:00Z', '2026-02-02T03:00:00Z')?.date).toBe('2026-02-02');
  });
});

describe('accumulator', () => {
  const messages = [
    at(1, '2026-02-02T03:00:00Z', 'me', { text: 'kitten 🎉' }),
    at(2, '2026-02-02T03:01:00Z', 'friend', { kind: 'voice', durationSeconds: 5 }),
  ];

  it('does not count the words or emojis of a duplicate', () => {
    const recap = createRecap(utc);
    for (const message of messages) recap.add(message);
    const repeat = at(1, '2026-04-04T00:00:00Z', 'friend', { text: 'puppy puppy 🎆' });
    expect(recap.add(repeat)).toBe('duplicate');
    expect(recap.finish()).toEqual(computeRecap(messages, utc));
  });

  it('keeps nothing that changes with the message object afterwards', () => {
    const copies: Message[] = messages.map((message) => ({ ...message }));
    const recap = createRecap(utc);
    for (const message of copies) recap.add(message);
    for (const message of copies) {
      Object.assign(message, { id: 99, timestamp: 0, sender: 'friend', text: 'changed 🎆' });
    }
    expect(recap.finish()).toEqual(computeRecap(messages, utc));
  });

  it('can be finished more than once without disturbing earlier results', () => {
    const recap = createRecap(utc);
    for (const message of messages) recap.add(message);
    const early = recap.finish();
    expect(recap.finish()).toEqual(early);
    recap.add(at(3, '2026-01-05T03:30:00Z', 'me', { kind: 'photo', text: 'puppy 🎆' }));
    expect(early).toEqual(computeRecap(messages, utc));
    expect(recap.finish().total).toBe(3);
  });

  it('leaves words out when asked, and nothing else', () => {
    const counted = computeRecap(messages, utc);
    expect(counted.topWord).toEqual({ word: 'kitten', count: 1 });
    expect(computeRecap(messages, { ...utc, countWords: false })).toEqual({
      ...counted,
      topWord: null,
    });
  });

  it('breaks a top word tie by string order, not by arrival', () => {
    const tied = [
      at(1, '2026-02-02T03:00:00Z', 'me', { text: 'zebra' }),
      at(2, '2026-02-02T03:01:00Z', 'me', { text: 'aardvark' }),
    ];
    expect(computeRecap(tied, utc).topWord?.word).toBe('aardvark');
    expect(computeRecap(tied.toReversed(), utc).topWord?.word).toBe('aardvark');
  });
});
