import { createLocalClock } from './clock.ts';
import { displayEmoji, emojiKeys } from './emoji.ts';
import type {
  AddResult,
  EmojiCount,
  Message,
  PerPerson,
  RecapAccumulator,
  RecapOptions,
  RecapStats,
  ReplyTime,
  Sender,
} from './types.ts';
import { countableWords } from './words.ts';

const CONVERSATION_GAP_MS = 6 * 60 * 60 * 1000;
const NIGHT_ENDS_AT_HOUR = 5;
const TOP_EMOJIS = 5;
const DAY_MS = 86_400_000;

/** All that is kept of a counted message. Its text never goes in here. */
interface Entry {
  timestamp: number;
  id: number;
  sender: Sender;
}

interface FirstEntry extends Entry {
  date: string;
}

interface NightEntry extends FirstEntry {
  time: string;
  secondOfNight: number;
}

// Timestamps have one-second resolution, so ties are common and the id has to settle them.
const byTimeThenId = (a: Entry, b: Entry): number => a.timestamp - b.timestamp || a.id - b.id;

const perPerson = <T>(make: () => T): PerPerson<T> => ({ me: make(), friend: make() });
const zeros = (length: number): number[] => new Array<number>(length).fill(0);

function bump<K>(counts: Map<K, number>, key: K, by = 1): void {
  counts.set(key, (counts.get(key) ?? 0) + by);
}

function bumpIndex(counts: number[], index: number): void {
  counts[index] = (counts[index] ?? 0) + 1;
}

/** Highest count first, then plain string order, so insertion order never decides. */
function ranked(counts: Map<string, number>): [string, number][] {
  return Array.from(counts).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
}

function topEmojis(counts: Map<string, number>): EmojiCount[] {
  return ranked(counts)
    .slice(0, TOP_EMOJIS)
    .map(([key, count]) => ({ emoji: displayEmoji(key), count }));
}

function replyTime(samples: number[]): ReplyTime | null {
  if (samples.length === 0) return null;
  samples.sort((a, b) => a - b);
  const middle = Math.floor(samples.length / 2);
  const upper = samples[middle] ?? 0;
  const lower = samples.length % 2 === 0 ? (samples[middle - 1] ?? 0) : upper;
  return { medianSeconds: (lower + upper) / 2, samples: samples.length };
}

/** `dates` must be in ascending order, which also makes ties go to the earliest. */
function busiestAndStreak(
  dates: string[],
  counts: Map<string, number>,
): Pick<RecapStats, 'busiestDay' | 'longestStreak'> {
  let busiestDay: RecapStats['busiestDay'] = null;
  let longestStreak: RecapStats['longestStreak'] = null;
  let previousDay = Number.NaN;
  let runStart = '';
  let runLength = 0;

  for (const date of dates) {
    const count = counts.get(date) ?? 0;
    if (busiestDay === null || count > busiestDay.count) busiestDay = { date, count };

    // Calendar day numbers, not elapsed time: a DST day is not 24 hours long.
    const day = Date.parse(date) / DAY_MS;
    if (day === previousDay + 1) {
      runLength++;
    } else {
      runStart = date;
      runLength = 1;
    }
    previousDay = day;
    if (longestStreak === null || runLength > longestStreak.days) {
      longestStreak = { days: runLength, from: runStart, to: date };
    }
  }
  return { busiestDay, longestStreak };
}

export function createRecap(options: RecapOptions): RecapAccumulator {
  const { timeZone, countWords = true } = options;
  const { from, to } = options.period;
  const clock = createLocalClock(timeZone);

  const seen = new Set<number>();
  const entries: Entry[] = [];
  let contextTimestamp: number | null = null;
  let first: FirstEntry | null = null;
  let night: NightEntry | null = null;

  const bySender = perPerson(() => 0);
  const byMonth = zeros(12);
  const byWeekday = zeros(7);
  const byHour = zeros(24);
  const byDate = new Map<string, number>();
  const emojis = perPerson(() => new Map<string, number>());
  const words = new Map<string, number>();
  const voiceCount = perPerson(() => 0);
  const stickers = perPerson(() => 0);
  const photos = perPerson(() => 0);
  let voiceSeconds = 0;

  function add(message: Message): AddResult {
    const { id, timestamp, sender, kind, text } = message;
    const local = clock(timestamp);

    if (local.date < from) {
      if (contextTimestamp === null || timestamp > contextTimestamp) contextTimestamp = timestamp;
      return 'before-period';
    }
    if (local.date >= to) return 'after-period';
    if (seen.has(id)) return 'duplicate';
    seen.add(id);

    const entry: Entry = { timestamp, id, sender };
    entries.push(entry);
    if (first === null || byTimeThenId(entry, first) < 0) first = { ...entry, date: local.date };

    bySender[sender]++;
    bumpIndex(byMonth, local.month - 1);
    bumpIndex(byWeekday, local.weekday);
    bumpIndex(byHour, local.hour);
    bump(byDate, local.date);

    if (local.hour < NIGHT_ENDS_AT_HOUR) {
      const secondOfNight = local.hour * 3600 + local.minute * 60 + local.second;
      if (
        night === null ||
        secondOfNight > night.secondOfNight ||
        (secondOfNight === night.secondOfNight && byTimeThenId(entry, night) < 0)
      ) {
        const time = [local.hour, local.minute]
          .map((part) => String(part).padStart(2, '0'))
          .join(':');
        night = { ...entry, date: local.date, time, secondOfNight };
      }
    }

    if (kind === 'voice') {
      voiceCount[sender]++;
      voiceSeconds += message.durationSeconds ?? 0;
    } else if (kind === 'sticker') {
      stickers[sender]++;
    } else if (kind === 'photo') {
      photos[sender]++;
    }

    if (text !== undefined) {
      for (const key of emojiKeys(text)) bump(emojis[sender], key);
      if (countWords) for (const word of countableWords(text)) bump(words, word);
    }
    return 'counted';
  }

  function finish(): RecapStats {
    entries.sort(byTimeThenId);

    const startedBy = perPerson(() => 0);
    const samples = perPerson((): number[] => []);
    let previousTimestamp = contextTimestamp;
    // The context message has no sender here: it never takes part in a reply.
    let previousSender: Sender | null = null;
    for (const { timestamp, sender } of entries) {
      if (previousTimestamp === null || timestamp - previousTimestamp >= CONVERSATION_GAP_MS) {
        startedBy[sender]++;
      } else if (previousSender !== null && previousSender !== sender) {
        samples[sender].push((timestamp - previousTimestamp) / 1000);
      }
      previousTimestamp = timestamp;
      previousSender = sender;
    }

    const overall = new Map(emojis.me);
    for (const [key, count] of emojis.friend) bump(overall, key, count);
    const topWord = ranked(words)[0];

    // Everything is copied so that a later add() cannot change a result already handed out.
    return {
      period: { from, to },
      timeZone,
      total: entries.length,
      bySender: { ...bySender },
      byMonth: [...byMonth],
      byWeekday: [...byWeekday],
      byHour: [...byHour],
      firstMessage: first && { timestamp: first.timestamp, date: first.date, sender: first.sender },
      ...busiestAndStreak(Array.from(byDate.keys()).sort(), byDate),
      conversations: { total: startedBy.me + startedBy.friend, startedBy },
      replyTime: { me: replyTime(samples.me), friend: replyTime(samples.friend) },
      latestNight: night && {
        timestamp: night.timestamp,
        date: night.date,
        time: night.time,
        sender: night.sender,
      },
      topEmojis: {
        overall: topEmojis(overall),
        me: topEmojis(emojis.me),
        friend: topEmojis(emojis.friend),
      },
      topWord: topWord ? { word: topWord[0], count: topWord[1] } : null,
      voice: { count: { ...voiceCount }, seconds: voiceSeconds },
      stickers: { ...stickers },
      photos: { ...photos },
    };
  }

  return { add, finish };
}

export function computeRecap(messages: Iterable<Message>, options: RecapOptions): RecapStats {
  const recap = createRecap(options);
  for (const message of messages) recap.add(message);
  return recap.finish();
}
