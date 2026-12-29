import { createLocalClock } from './clock.ts';
import { MIN } from './cards.ts';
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
  WordCount,
} from './types.ts';
import {
  collapse,
  countable,
  isLaugh,
  isQuestion,
  isShout,
  isStretched,
  longestRun,
  tokens,
} from './words.ts';

const CONVERSATION_GAP_MS = 6 * 60 * 60 * 1000;
const NIGHT_ENDS_AT_HOUR = 5;
const TOP_EMOJIS = 5;
const TOP_WORDS = 5;
/** Said this often by one and never by the other, a word is that person's own. */
const OWN_WORD = 5;
const HOUR_MS = 60 * 60 * 1000;
const LAUGHS = new Set(['😂', '🤣']);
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

/** Two slots a month for each word, mine then the friend's. */
type Uses = Map<string, number[]>;

const slot = (month: number, sender: Sender) => (month - 1) * 2 + (sender === 'me' ? 0 : 1);

function note(uses: Uses, word: string, at: number): void {
  const slots = uses.get(word) ?? zeros(24);
  bumpIndex(slots, at);
  uses.set(word, slots);
}

const saidBy = (slots: number[], sender: Sender) =>
  slots.reduce((sum, n, i) => (i % 2 === (sender === 'me' ? 0 : 1) ? sum + n : sum), 0);
const said = (slots: number[] | undefined) => slots?.reduce((sum, n) => sum + n, 0) ?? 0;

/**
 * The word a stretched spelling was drawn out from. Which letters were doubled to begin
 * with is read from the chat's own plain spellings: "gooood" goes to "good" where that was
 * said more than "god". With neither said, one letter is kept.
 */
function baseOf(spelling: string, plain: Uses): string {
  const one = collapse(spelling, 1);
  const two = collapse(spelling, 2);
  return said(plain.get(two)) > said(plain.get(one)) ? two : one;
}

/** Puts each stretched spelling with the word it was drawn out from. */
function unstretch(plain: Uses, stretched: Uses): Uses {
  const all: Uses = new Map(Array.from(plain, ([word, slots]) => [word, [...slots]]));
  for (const [spelling, slots] of stretched) {
    const word = baseOf(spelling, plain);
    if (!countable(word)) continue;
    const into = all.get(word) ?? zeros(24);
    slots.forEach((n, i) => (into[i] = (into[i] ?? 0) + n));
    all.set(word, into);
  }
  return all;
}

function stretches(plain: Uses, stretched: Uses, sender: Sender): RecapStats['stretches']['me'] {
  // How often the word behind a spelling came up, however it was spelled. A spelling is
  // only named if that word is a habit, not something said the once.
  const family = new Map(Array.from(plain, ([word, slots]) => [word, said(slots)]));
  for (const [spelling, slots] of stretched) bump(family, baseOf(spelling, plain), said(slots));

  let count = 0;
  let longest: string | null = null;
  for (const [spelling, slots] of stretched) {
    const times = saidBy(slots, sender);
    // "мммм" is one letter however long it goes on: nothing to show as a word.
    if (times === 0 || (collapse(spelling, 1).match(/\p{L}/gu)?.length ?? 0) < 2) continue;
    count += times;
    if ((family.get(baseOf(spelling, plain)) ?? 0) < MIN.listedUses) continue;
    const further =
      longest === null ||
      longestRun(spelling) - longestRun(longest) > 0 ||
      (longestRun(spelling) === longestRun(longest) &&
        (spelling.length > longest.length ||
          (spelling.length === longest.length && spelling < longest)));
    if (further) longest = spelling;
  }
  return { count, longest };
}

function ofEach(uses: Uses, sender: Sender): Map<string, number> {
  const counts = new Map<string, number>();
  for (const [word, slots] of uses) {
    const n = saidBy(slots, sender);
    if (n > 0) counts.set(word, n);
  }
  return counts;
}

const listed = ([word, count]: [string, number]): WordCount => ({ word, count });

function wordStats(plain: Uses, stretched: Uses, laughs: PerPerson<Map<string, number>>) {
  const uses = unstretch(plain, stretched);
  const counts = perPerson(() => new Map<string, number>());
  counts.me = ofEach(uses, 'me');
  counts.friend = ofEach(uses, 'friend');

  const own = (mine: Map<string, number>, theirs: Map<string, number>) => {
    const found = ranked(mine).find(([word, n]) => n >= OWN_WORD && !theirs.has(word));
    return found ? listed(found) : null;
  };
  // A word typed once or twice is not listed: in a small chat it would be the message.
  const often = ([, n]: [string, number]) => n >= MIN.listedUses;
  const laugh = (counted: Map<string, number>) => {
    const [first] = ranked(counted);
    return first && often(first) ? listed(first) : null;
  };

  const [top] = ranked(new Map(Array.from(uses, ([word, slots]) => [word, said(slots)])));
  let topWord: RecapStats['topWord'] = null;
  if (top && often(top)) {
    const [word, count] = top;
    const slots = uses.get(word) ?? zeros(24);
    topWord = {
      word,
      count,
      bySender: { me: saidBy(slots, 'me'), friend: saidBy(slots, 'friend') },
      byMonth: zeros(12).map((_, i) => (slots[i * 2] ?? 0) + (slots[i * 2 + 1] ?? 0)),
    };
  }

  return {
    topWord,
    words: {
      me: ranked(counts.me).filter(often).slice(0, TOP_WORDS).map(listed),
      friend: ranked(counts.friend).filter(often).slice(0, TOP_WORDS).map(listed),
    },
    ownWord: { me: own(counts.me, counts.friend), friend: own(counts.friend, counts.me) },
    laughWord: { me: laugh(laughs.me), friend: laugh(laughs.friend) },
    stretches: {
      me: stretches(plain, stretched, 'me'),
      friend: stretches(plain, stretched, 'friend'),
    },
  };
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
  const plainUses: Uses = new Map();
  const stretchedUses: Uses = new Map();
  const laughSpellings = perPerson(() => new Map<string, number>());
  const shouts = perPerson(() => 0);
  const questions = perPerson(() => 0);
  const atNight = perPerson(() => 0);
  const laughs = perPerson(() => 0);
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
      atNight[sender]++;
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
      const keys = emojiKeys(text);
      for (const key of keys) bump(emojis[sender], key);
      if (keys.some((key) => LAUGHS.has(key))) laughs[sender]++;
      if (isShout(text)) shouts[sender]++;
      if (isQuestion(text)) questions[sender]++;
      if (countWords) {
        const at = slot(local.month, sender);
        for (const word of tokens(text)) {
          if (isLaugh(word)) bump(laughSpellings[sender], word);
          else if (isStretched(word)) note(stretchedUses, word, at);
          else if (countable(word)) note(plainUses, word, at);
        }
      }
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
    const inARow = perPerson(() => 0);
    let row = 0;
    let longestGap = 0;
    let broke: Entry | null = null;
    for (const entry of entries) {
      const { timestamp, sender } = entry;
      // Silence is counted between two messages of the period, not from the year before.
      if (previousSender !== null && previousTimestamp !== null) {
        const gap = timestamp - previousTimestamp;
        if (gap > longestGap) {
          longestGap = gap;
          broke = entry;
        }
      }
      const opening =
        previousTimestamp === null || timestamp - previousTimestamp >= CONVERSATION_GAP_MS;
      if (opening) {
        startedBy[sender]++;
      } else if (previousSender !== null && previousSender !== sender) {
        samples[sender].push((timestamp - (previousTimestamp ?? timestamp)) / 1000);
      }
      row = !opening && previousSender === sender ? row + 1 : 1;
      inARow[sender] = Math.max(inARow[sender], row);
      previousTimestamp = timestamp;
      previousSender = sender;
    }

    const overall = new Map(emojis.me);
    for (const [key, count] of emojis.friend) bump(overall, key, count);
    const dates = Array.from(byDate.keys()).sort();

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
      activeDays: dates.map((date) => ({ date, count: byDate.get(date) ?? 0 })),
      ...busiestAndStreak(dates, byDate),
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
      laughs: { ...laughs },
      ...wordStats(plainUses, stretchedUses, laughSpellings),
      voice: { count: { ...voiceCount }, seconds: voiceSeconds },
      stickers: { ...stickers },
      photos: { ...photos },
      shouts: { ...shouts },
      questions: { ...questions },
      night: { ...atNight },
      inARow,
      silence: broke && {
        hours: Math.floor(longestGap / HOUR_MS),
        date: clock(broke.timestamp).date,
        brokenBy: broke.sender,
      },
    };
  }

  return { add, finish };
}

export function computeRecap(messages: Iterable<Message>, options: RecapOptions): RecapStats {
  const recap = createRecap(options);
  for (const message of messages) recap.add(message);
  return recap.finish();
}
