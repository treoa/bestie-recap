import type { Message, MessageKind, Sender } from '../types.ts';

// The demo chat must be identical on every run and every device, so it uses its own
// seeded generator and fixed timestamps: never Math.random or Date.now.

/** mulberry32: a small public-domain PRNG returning [0, 1). */
function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Asia/Almaty has been UTC+5 all year since March 2024.
const OFFSET_HOURS = 5;
const DAY = 86_400_000;
const FIRST_DAY = Date.UTC(2025, 11, 29);
const LAST_DAY = Date.UTC(2026, 11, 24);

const LINES = [
  'coffee? ☕️',
  'coffee after class?',
  'I need coffee so badly 😭',
  'coffee first, then we talk',
  'you owe me a coffee 😌',
  'are you awake',
  'look at this 😂',
  'I am crying 😂😂😂',
  'no way!!',
  'tell me everything 👀',
  'ok I am on my way 🏃‍♀️',
  'five minutes, promise',
  'that was so funny 😂',
  'miss you 🥹',
  'proud of you ❤️',
  'you got this 💪🏽',
  'good night 🌙',
  'good morning ☀️',
  'did you eat?',
  'matcha or coffee',
  'the deadline is tomorrow 🙃',
  'movie on Friday? 🍿',
  'happy for you 🥳',
  'call me when you can',
  'сәлем! қалайсың? 🌷',
  'кофе ішеміз бе? ☕️',
  'жарайды 👍🏽',
  'рахмет, жаным ❤️',
  'ты где? 🤔',
  'всё, выхожу 🚕',
  'это гениально 😂',
  'давай завтра ✨',
];

// Each also has ways of their own, so the pages about their words have something to show.
const OWN_LINES: Record<Sender, readonly string[]> = {
  me: ['DANAAAAAA look', 'omg bestie 🫠', 'NOOOOO WAY', 'hahaha ok bestie'],
  friend: ['AIDAAAAAAAA', 'yesssss ✨', 'ахахах это шедевр', 'пожалуйста 🥺'],
};
/** One in this many texts is such a line. */
const OWN_EVERY = 40;

const HOUR_WEIGHTS = [
  2, 1, 0.5, 0.2, 0.1, 0.1, 0.3, 2, 4, 5, 5, 6, 8, 8, 6, 6, 7, 9, 10, 12, 13, 14, 11, 6,
];

const KINDS: [MessageKind, number][] = [
  ['text', 0.79],
  ['photo', 0.08],
  ['voice', 0.055],
  ['sticker', 0.055],
  ['video_note', 0.008],
  ['gif', 0.006],
  ['video', 0.003],
  ['file', 0.002],
  ['call', 0.001],
];

export function generateSampleMessages(seed = 2026): Message[] {
  const random = prng(seed);
  const between = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => {
    const item = items[Math.floor(random() * items.length)];
    if (item === undefined) throw new Error('empty list');
    return item;
  };
  const weighted = <T>(items: readonly (readonly [T, number])[]): T => {
    let roll = random() * items.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [item, weight] of items) {
      roll -= weight;
      if (roll <= 0) return item;
    }
    return pick(items)[0];
  };
  const hours = HOUR_WEIGHTS.map((weight, hour) => [hour, weight] as const);

  const drafts: Omit<Message, 'id'>[] = [];
  const push = (timestamp: number, sender: Sender, kind: MessageKind, text?: string) => {
    const message: Omit<Message, 'id'> = { timestamp, sender, kind };
    if (text !== undefined) message.text = text;
    if (kind === 'voice') message.durationSeconds = between(4, 95);
    if (kind === 'video_note' || kind === 'video') message.durationSeconds = between(5, 55);
    if (kind === 'call') message.durationSeconds = between(40, 2400);
    drafts.push(message);
  };
  const other = (sender: Sender): Sender => (sender === 'me' ? 'friend' : 'me');

  const conversation = (start: number, opener: Sender, length: number) => {
    let timestamp = start;
    let sender = opener;
    for (let i = 0; i < length; i++) {
      const kind = weighted(KINDS);
      const captioned = kind === 'text' || (kind === 'photo' && random() < 0.3);
      push(timestamp, sender, kind, captioned ? pick(LINES) : undefined);
      if (random() < 0.62) sender = other(sender);
      // Dana ("friend") answers faster than Aida ("me").
      timestamp += (sender === 'friend' ? between(8, 150) : between(20, 420)) * 1000;
    }
  };

  for (let day = FIRST_DAY; day <= LAST_DAY; day += DAY) {
    const date = new Date(day).toISOString().slice(5, 10);
    const inSummerStreak = day >= Date.UTC(2026, 4, 25) && day <= Date.UTC(2026, 6, 18);
    if (!inSummerStreak && random() < 0.16) continue;

    const conversations = weighted([
      [1, 5],
      [2, 3],
      [3, 1],
    ] as const);
    for (let i = 0; i < conversations; i++) {
      const hour = weighted(hours);
      const start = day + (hour - OFFSET_HOURS) * 3_600_000 + between(0, 3599) * 1000;
      conversation(start, random() < 0.57 ? 'me' : 'friend', between(2, 16));
    }
    // Aida's birthday: the busiest day of the year.
    if (date === '03-14') conversation(day + (11 - OFFSET_HOURS) * 3_600_000, 'friend', 180);
  }

  // Swapped in afterwards, so that they take no random draws and no times or counts move.
  const used: Record<Sender, number> = { me: 0, friend: 0 };
  drafts
    .filter((draft) => draft.text !== undefined)
    .forEach((draft, index) => {
      if (index % OWN_EVERY !== 0) return;
      const lines = OWN_LINES[draft.sender];
      const line = lines[used[draft.sender]++ % lines.length];
      if (line !== undefined) draft.text = line;
    });

  // One memorable very late message.
  push(Date.UTC(2026, 9, 3, 4 - OFFSET_HOURS, 47, 12), 'friend', 'text', 'are you still up?? 👀');

  drafts.sort((a, b) => a.timestamp - b.timestamp);
  return drafts.map((draft, index) => ({ id: index + 1, ...draft }));
}
