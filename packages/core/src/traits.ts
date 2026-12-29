// Words the recap gives a pair: one for the cover, and one habit for each of the two.
// Plain counts against fixed lines, no models. A habit is only ever given to the person
// who does it more than the other, so a card cannot claim what is not so.

import type { PerPerson, RecapStats, Sender } from './types.ts';

/** Below this many messages there is too little to read anything into. */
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
   * What earned it: laughs, streak days, voice messages, photos, the busiest day's
   * messages, the days of the longest silence, a share of messages (0 to 1), the slower
   * median reply in seconds, or for tomo the number of messages.
   */
  value: number;
}

// How much of each it takes to count as this pair's mark. The shares sit above an even
// spread (a season 1 month in 4, the weekend 2 days in 7, night 7 hours in 24, morning 5):
// a flat chat has earned none of them.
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
  /** The busiest day against the average day that had any message. */
  burst: 6,
  silenceHours: 14 * 24,
} as const;

// And the least there must be, so that one voice note or one reply earns nothing.
const LEAST = { laughs: 10, voice: 5, replies: 3, photos: 30, busiestDay: 150 } as const;

/**
 * No word counts for more than this many times its line. Laughs or a streak can run to
 * many times theirs, and would otherwise be the word for nearly every pair.
 */
const CAP = 1.5;

const NIGHT_HOURS = [22, 23, 0, 1, 2, 3, 4];
const MORNING_HOURS = [5, 6, 7, 8, 9];
/** Saturday and Sunday, in a week that starts on Monday. */
const WEEKEND = [5, 6];
// Months from January as 0, with the seasons as the northern half of the world has them.
const SEASONS: [Season, number[]][] = [
  ['haru', [2, 3, 4]],
  ['natsu', [5, 6, 7]],
  ['aki', [8, 9, 10]],
  ['fuyu', [11, 0, 1]],
];

type Candidate = [CoverWordId, value: number, strength: number];

/**
 * The one that stands furthest past its own line, or 'tomo' (friend) when none does. Of
 * words equally strong the rarer wins, which is the order they are listed in.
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
  // A stable sort: of two equally strong, the one listed first stays first.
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
  /** The person's own figure: a count, or for sokuresu their median reply in seconds. */
  value: number;
}

// The least of each before it says anything about a person.
const MIN = {
  started: 5,
  replySamples: 3,
  /** A slower typical reply than this is not "straight away", however slow the other is. */
  quickReplySeconds: 300,
  laughs: 10,
  photos: 5,
  stickers: 10,
} as const;

/** The habit where this person stands furthest ahead of the other, if any. */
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
    // Compared as printed, so this cannot disagree with the reply card.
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

/** One habit each, or null when either of the two has none that is true. */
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

/** One thing the two can be compared on. `winner` has more of it, or replies sooner. */
export interface Duel {
  id: DuelId;
  me: number;
  friend: number;
  winner: Sender;
}

/** The person with more must have at least this much for it to be worth a line. */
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

/** Every comparison these two have a clear answer to, always in the same order. */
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
    // Compared as printed, so this cannot disagree with the reply page.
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

// What is fun to guess comes first; what an earlier page already told is left out.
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

/** The questions of the guessing page, or fewer than three when there is not enough. */
export function quiz(stats: RecapStats): Duel[] {
  const all = duels(stats);
  return GUESSABLE.flatMap((id) => all.filter((duel) => duel.id === id)).slice(0, QUIZ_QUESTIONS);
}
