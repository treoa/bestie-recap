// A recap that arrives by link was not necessarily made by this app: anyone can lock a recap
// of their own making and send the link. So every figure is checked before it is saved or
// drawn, above all that what should be a number is one.

import type { RecapStats, WordCount } from '@bestie/core';

export interface Shared {
  me: string;
  friend: string;
  stats: RecapStats;
}

type Check = (value: unknown) => boolean;

const count: Check = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1e14;
// A Telegram message holds 4096 characters, so no word needs more.
const string: Check = (v) => typeof v === 'string' && v.length <= 4096;
// Telegram's first and last names are 64 characters each.
const name: Check = (v) => typeof v === 'string' && v.length <= 256;
const date: Check = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const time: Check = (v) => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v);
const sender: Check = (v) => v === 'me' || v === 'friend';

const maybe =
  (check: Check): Check =>
  (v) =>
    v === null || check(v);
const list =
  (check: Check, most: number, least = 0): Check =>
  (v) =>
    Array.isArray(v) && v.length >= least && v.length <= most && v.every(check);
const exactly = (check: Check, length: number) => list(check, length, length);

/** An object with these fields, each passing. The type makes a missing check a type error. */
function shape<T>(fields: Record<keyof T, Check>): Check {
  const checks = Object.entries<Check>(fields);
  return (v) =>
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    checks.every(([name, check]) => check((v as Record<string, unknown>)[name]));
}

const pair = (check: Check) => shape<{ me: unknown; friend: unknown }>({ me: check, friend: check });
const emoji = shape<{ emoji: string; count: number }>({ emoji: string, count });
const word = shape<WordCount>({ word: string, count });
const day = shape<{ date: string; count: number }>({ date, count });

const stats = shape<RecapStats>({
  period: shape<RecapStats['period']>({ from: date, to: date }),
  timeZone: string,
  total: count,
  bySender: pair(count),
  byMonth: exactly(count, 12),
  byWeekday: exactly(count, 7),
  byHour: exactly(count, 24),
  firstMessage: maybe(
    shape<NonNullable<RecapStats['firstMessage']>>({ timestamp: count, date, sender }),
  ),
  activeDays: list(day, 367),
  busiestDay: maybe(day),
  longestStreak: maybe(
    shape<NonNullable<RecapStats['longestStreak']>>({ days: count, from: date, to: date }),
  ),
  conversations: shape<RecapStats['conversations']>({ total: count, startedBy: pair(count) }),
  replyTime: pair(maybe(shape<{ medianSeconds: number; samples: number }>({
    medianSeconds: count,
    samples: count,
  }))),
  latestNight: maybe(
    shape<NonNullable<RecapStats['latestNight']>>({ timestamp: count, date, time, sender }),
  ),
  topEmojis: shape<RecapStats['topEmojis']>({
    overall: list(emoji, 5),
    me: list(emoji, 5),
    friend: list(emoji, 5),
  }),
  laughs: pair(count),
  topWord: maybe(
    shape<NonNullable<RecapStats['topWord']>>({
      word: string,
      count,
      bySender: pair(count),
      byMonth: exactly(count, 12),
    }),
  ),
  voice: shape<RecapStats['voice']>({ count: pair(count), seconds: count }),
  stickers: pair(count),
  photos: pair(count),
  words: pair(list(word, 5)),
  ownWord: pair(maybe(word)),
  laughWord: pair(maybe(word)),
  stretches: pair(shape<{ count: number; longest: string | null }>({ count, longest: maybe(string) })),
  shouts: pair(count),
  questions: pair(count),
  night: pair(count),
  inARow: pair(count),
  silence: maybe(
    shape<NonNullable<RecapStats['silence']>>({ hours: count, date, brokenBy: sender }),
  ),
});

const shared = shape<Shared>({ me: name, friend: name, stats });

/** The recap in `value`, or null when any part of it is not what a count makes. */
export function readShared(value: unknown): Shared | null {
  if (!shared(value)) return null;
  const { me, friend, stats: figures } = value as Shared;
  return { me, friend, stats: figures };
}
