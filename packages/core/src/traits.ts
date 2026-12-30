// Picks a word for the cover and one habit for each person, using simple counts and thresholds (no
// models). A habit only goes to the person who does it more than the other.

import type { PerPerson, RecapStats, Sender } from './types.ts';

/** Below this many messages there isn't enough to go on. */
const MIN_MESSAGES = 20;

type Season = 'haru' | 'natsu' | 'aki' | 'fuyu';

export type CoverWordId =
  | 'hanabi'
  | 'saikai'
  | 'omoide'
  | Season
  | 'shuumatsu'
  | 'koe'
  | 'yoru'
  | 'asa'
  | 'hayai'
  | 'warai'
  | 'tsuzuku'
  | 'tomo';

export interface CoverWord {
  word: CoverWordId;
  /**
   * The figure behind the word: laughs, streak days, voice messages, photos, busiest day's
   * messages, days of the longest silence, a share of messages (0-1), median reply seconds of the
   * slower person, or total messages for tomo.
   */
  value: number;
}

// Threshold for each word. Shares are set above an even spread (a season is 1/4 of the year, the
// weekend 2/7 of the week, night 7/24 of the day, morning 5/24), so an evenly spread chat earns
// none of them.
const LINE = {
  laughShare: 0.05,
  streakDays: 30,
  voiceShare: 0.03,
  nightShare: 0.35,
  morningShare: 0.3,
  replySeconds: 120,
  seasonShare: 0.35,
  weekendShare: 0.38,
  photoShare: 0.05,
  /** Busiest day compared with the average active day. */
  burst: 6,
  silenceHours: 14 * 24,
} as const;

// Minimum absolute numbers, so a single voice note or reply doesn't count.
const LEAST = { laughs: 10, voice: 5, replies: 3, photos: 30, busiestDay: 150 } as const;

/**
 * Scores are capped at this multiple of the threshold. Otherwise laughs or streaks, which can go
 * far above it, would win almost every time.
 */
const CAP = 1.5;

const NIGHT_HOURS = [22, 23, 0, 1, 2, 3, 4];
const MORNING_HOURS = [5, 6, 7, 8, 9];
/** Saturday and Sunday (week starts on Monday). */
const WEEKEND = [5, 6];
// Months are 0-based. Seasons are for the northern hemisphere.
const SEASONS: [Season, number[]][] = [
  ['haru', [2, 3, 4]],
  ['natsu', [5, 6, 7]],
  ['aki', [8, 9, 10]],
  ['fuyu', [11, 0, 1]],
];

type Candidate = [CoverWordId, value: number, strength: number];

/**
 * Returns the word furthest above its threshold, or 'tomo' (friend) if none is. On a tie the rarer
 * word wins (they're listed in that order).
 */
export function coverWord(stats: RecapStats): CoverWord {
  const { total, replyTime } = stats;
  const plain: CoverWord = { word: 'tomo', value: total };
  if (total < MIN_MESSAGES) return plain;

  const share = (counts: number[], indices: number[]) =>
    indices.reduce((sum, i) => sum + (counts[i] ?? 0), 0) / total;
  const laughs = stats.laughs.me + stats.laughs.friend;
  const voice = stats.voice.count.me + stats.voice.count.friend;
  const photos = stats.photos.me + stats.photos.friend;
  const streak = stats.longestStreak?.days ?? 0;
  const busiest = stats.busiestDay?.count ?? 0;
  const silence = stats.silence?.hours ?? 0;
  const night = share(stats.byHour, NIGHT_HOURS);
  const morning = share(stats.byHour, MORNING_HOURS);
  const weekend = share(stats.byWeekday, WEEKEND);
  const slower =
    replyTime.me &&
    replyTime.friend &&
    Math.min(replyTime.me.samples, replyTime.friend.samples) >= LEAST.replies
      ? Math.max(replyTime.me.medianSeconds, replyTime.friend.medianSeconds)
      : Number.POSITIVE_INFINITY;

  const candidates: Candidate[] = [
    [
      'hanabi',
      busiest,
      busiest >= LEAST.busiestDay ? (busiest * stats.activeDays.length) / total / LINE.burst : 0,
    ],
    ['saikai', Math.floor(silence / 24), silence / LINE.silenceHours],
    ['omoide', photos, photos >= LEAST.photos ? photos / total / LINE.photoShare : 0],
    ...SEASONS.map(([word, months]): Candidate => {
      const part = share(stats.byMonth, months);
      return [word, part, part / LINE.seasonShare];
    }),
    ['shuumatsu', weekend, weekend / LINE.weekendShare],
    ['koe', voice, voice >= LEAST.voice ? voice / total / LINE.voiceShare : 0],
    ['yoru', night, night / LINE.nightShare],
    ['asa', morning, morning / LINE.morningShare],
    ['hayai', slower, LINE.replySeconds / Math.max(slower, 1)],
    ['warai', laughs, laughs >= LEAST.laughs ? laughs / total / LINE.laughShare : 0],
    ['tsuzuku', streak, streak / LINE.streakDays],
  ];
  // The sort is stable, so ties keep the listed order.
  const [best] = candidates.sort((a, b) => Math.min(b[2], CAP) - Math.min(a[2], CAP));
  return best && best[2] >= 1 ? { word: best[0], value: best[1] } : plain;
}

export type HabitId =
  | 'iidashippe'
  | 'sokuresu'
  | 'waraijogo'
  | 'oshaberi'
  | 'shashinka'
  | 'sutanpuha';

export interface Habit {
  habit: HabitId;
  /** The person's own number: a count, or median reply seconds for sokuresu. */
  value: number;
}

// Minimums before a habit says anything about someone.
const MIN = {
  started: 5,
  replySamples: 3,
  /** A median reply slower than this is never called quick. */
  quickReplySeconds: 300,
  laughs: 10,
  photos: 5,
  stickers: 10,
} as const;

/** The habit where this person is furthest ahead of the other, if any. */
function habitOf(stats: RecapStats, who: Sender): Habit | null {
  const them: Sender = who === 'me' ? 'friend' : 'me';
  const found: (Habit & { lead: number })[] = [];
  const ahead = (habit: HabitId, counts: PerPerson<number>, atLeast: number) => {
    const mine = counts[who];
    const theirs = counts[them];
    if (mine >= atLeast && mine > theirs) {
      found.push({ habit, value: mine, lead: mine / Math.max(theirs, 1) });
    }
  };

  ahead('iidashippe', stats.conversations.startedBy, MIN.started);
  const mine = stats.replyTime[who];
  const theirs = stats.replyTime[them];
  if (
    mine &&
    theirs &&
    Math.min(mine.samples, theirs.samples) >= MIN.replySamples &&
    mine.medianSeconds <= MIN.quickReplySeconds &&
    // Compare rounded values, so this matches the reply card.
    Math.round(mine.medianSeconds) < Math.round(theirs.medianSeconds)
  ) {
    found.push({
      habit: 'sokuresu',
      value: mine.medianSeconds,
      lead: theirs.medianSeconds / Math.max(mine.medianSeconds, 1),
    });
  }
  ahead('waraijogo', stats.laughs, MIN.laughs);
  ahead('oshaberi', stats.bySender, 1);
  ahead('shashinka', stats.photos, MIN.photos);
  ahead('sutanpuha', stats.stickers, MIN.stickers);

  const [best] = found.sort((a, b) => b.lead - a.lead);
  return best ? { habit: best.habit, value: best.value } : null;
}

/** One habit each, or null if either person has none. */
export function habits(stats: RecapStats): PerPerson<Habit> | null {
  if (stats.total < MIN_MESSAGES) return null;
  const me = habitOf(stats, 'me');
  const friend = habitOf(stats, 'friend');
  return me && friend ? { me, friend } : null;
}

export type DuelId =
  | 'messages'
  | 'starts'
  | 'replies'
  | 'night'
  | 'laughs'
  | 'questions'
  | 'inARow'
  | 'shouts'
  | 'stretches'
  | 'voice'
  | 'stickers'
  | 'photos';

/** One comparison between the two. `winner` has more, or replies faster. */
export interface Duel {
  id: DuelId;
  me: number;
  friend: number;
  winner: Sender;
}

/** The winner needs at least this much for the comparison to be shown. */
const ENOUGH: Record<Exclude<DuelId, 'replies'>, number> = {
  messages: 1,
  starts: 5,
  night: 5,
  laughs: 10,
  questions: 10,
  inARow: 4,
  shouts: 5,
  stretches: 5,
  voice: 5,
  stickers: 10,
  photos: 5,
};

/** All comparisons with a clear winner, in a fixed order. */
export function duels(stats: RecapStats): Duel[] {
  if (stats.total < MIN_MESSAGES) return [];
  const counts: Record<Exclude<DuelId, 'replies'>, PerPerson<number>> = {
    messages: stats.bySender,
    starts: stats.conversations.startedBy,
    night: stats.night,
    laughs: stats.laughs,
    questions: stats.questions,
    inARow: stats.inARow,
    shouts: stats.shouts,
    stretches: { me: stats.stretches.me.count, friend: stats.stretches.friend.count },
    voice: stats.voice.count,
    stickers: stats.stickers,
    photos: stats.photos,
  };
  const found: Duel[] = [];
  const counted = (id: Exclude<DuelId, 'replies'>) => {
    const { me, friend } = counts[id];
    if (me !== friend && Math.max(me, friend) >= ENOUGH[id]) {
      found.push({ id, me, friend, winner: me > friend ? 'me' : 'friend' });
    }
  };

  counted('messages');
  counted('starts');
  const { me, friend } = stats.replyTime;
  if (
    me &&
    friend &&
    Math.min(me.samples, friend.samples) >= MIN.replySamples &&
    // Compare rounded values, so this matches the reply page.
    Math.round(me.medianSeconds) !== Math.round(friend.medianSeconds)
  ) {
    found.push({
      id: 'replies',
      me: me.medianSeconds,
      friend: friend.medianSeconds,
      winner: me.medianSeconds < friend.medianSeconds ? 'me' : 'friend',
    });
  }
  for (const id of ['night', 'laughs', 'questions', 'inARow'] as const) counted(id);
  for (const id of ['shouts', 'stretches', 'voice', 'stickers', 'photos'] as const) counted(id);
  return found;
}

// The most fun ones to guess come first. Anything shown on an earlier page is left out.
const GUESSABLE: DuelId[] = [
  'night',
  'inARow',
  'questions',
  'shouts',
  'stretches',
  'laughs',
  'stickers',
  'photos',
  'voice',
];
export const QUIZ_QUESTIONS = 3;

/** Quiz questions, or fewer than three if there isn't enough data. */
export function quiz(stats: RecapStats): Duel[] {
  const all = duels(stats);
  return GUESSABLE.flatMap((id) => all.filter((duel) => duel.id === id)).slice(0, QUIZ_QUESTIONS);
}
