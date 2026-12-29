// The only figures that go to anyone but Telegram in a readable form: a deployed copy sends
// them for each newly counted recap, and says so. (A whole recap goes only locked, on request:
// apps/web/src/share/link.ts.) They are for the pair and rounded, with no name. That does not make
// a row untraceable: whoever holds the table and a pair's exact card figures can find it,
// so nothing shown to the user may call these anonymous.

import { MIN } from './cards.ts';
import type { PerPerson, RecapStats } from './types.ts';

/** Every field there is, with the largest value the server accepts for it. */
export const SHARED_LIMITS = {
  year: 2100,
  messages: 10_000_000,
  activeDays: 366,
  streakDays: 366,
  conversations: 10_000_000,
  replySeconds: 6 * 60 * 60,
  voiceMessages: 10_000_000,
  voiceSeconds: 366 * 24 * 60 * 60,
  photos: 10_000_000,
  stickers: 10_000_000,
  busiestDayMessages: 10_000_000,
  longestSilenceHours: 366 * 24,
  nightMessages: 10_000_000,
  laughs: 10_000_000,
  shouts: 10_000_000,
  questions: 10_000_000,
  // Which hour (0 to 23), weekday (0 is Monday) and month (1 to 12) had the most.
  busiestHour: 23,
  busiestWeekday: 6,
  busiestMonth: 12,
} as const;

export type SharedField = keyof typeof SHARED_LIMITS;
export const SHARED_FIELDS = Object.keys(SHARED_LIMITS) as SharedField[];

/** Null when there is nothing to say: no reply to time, or no message at all. */
const MAY_BE_NULL = ['replySeconds', 'busiestHour', 'busiestWeekday', 'busiestMonth'] as const;
type Unknown = (typeof MAY_BE_NULL)[number];

// replySeconds is halfway between the two typical replies, so that it is neither person's.
export type SharedNumbers = Record<Exclude<SharedField, Unknown>, number> &
  Record<Unknown, number | null>;

/** Down to two significant figures, and never finer than ten. */
function rounded(value: number): number {
  const step = Math.max(10, 10 ** (Math.floor(Math.log10(Math.max(1, value))) - 1));
  return Math.floor(value / step) * step;
}

/** Which bucket has the most, counting from `first`; null when all are empty. */
function peak(buckets: number[], first = 0): number | null {
  const most = Math.max(...buckets);
  return most > 0 ? buckets.indexOf(most) + first : null;
}

export function sharedNumbers(stats: RecapStats): SharedNumbers {
  const both = ({ me, friend }: PerPerson<number>) => rounded(me + friend);
  const { me, friend } = stats.replyTime;
  // The same evidence the reply time card asks of each of them.
  const timed = me && friend && Math.min(me.samples, friend.samples) >= MIN.replySamplesEach;
  return {
    year: Number(stats.period.from.slice(0, 4)),
    messages: rounded(stats.total),
    activeDays: rounded(stats.activeDays.length),
    streakDays: rounded(stats.longestStreak?.days ?? 0),
    conversations: rounded(stats.conversations.total),
    replySeconds: timed ? rounded((me.medianSeconds + friend.medianSeconds) / 2) : null,
    voiceMessages: both(stats.voice.count),
    voiceSeconds: rounded(stats.voice.seconds),
    photos: both(stats.photos),
    stickers: both(stats.stickers),
    busiestDayMessages: rounded(stats.busiestDay?.count ?? 0),
    longestSilenceHours: rounded(stats.silence?.hours ?? 0),
    nightMessages: both(stats.night),
    laughs: both(stats.laughs),
    shouts: both(stats.shouts),
    questions: both(stats.questions),
    busiestHour: peak(stats.byHour),
    busiestWeekday: peak(stats.byWeekday),
    busiestMonth: peak(stats.byMonth, 1),
  };
}

/** Exactly the fields above, whole and in range, or null. For the server, which trusts nobody. */
export function readSharedNumbers(value: unknown): SharedNumbers | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const given = value as Record<string, unknown>;
  if (Object.keys(given).length !== SHARED_FIELDS.length) return null;
  const fits = (field: SharedField) => {
    if (!Object.hasOwn(given, field)) return false;
    const n = given[field];
    if (n === null) return (MAY_BE_NULL as readonly string[]).includes(field);
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= SHARED_LIMITS[field];
  };
  return SHARED_FIELDS.every(fits) ? (given as SharedNumbers) : null;
}
