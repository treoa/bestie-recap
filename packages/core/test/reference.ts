// A slow, obvious second implementation to compare core against on the sample chat.
// It must not import anything from core but types: a shared helper would hide its own bugs.

import type { EmojiCount, Message, PerPerson, RecapStats, ReplyTime, Sender } from '../src/types.ts';

// Asia/Almaty has been a flat +05:00 since March 2024, so no Intl is needed.
const OFFSET = 5 * 3_600_000;

// Every line the sample generator can send, read by hand: its emojis as they should be
// reported, and its content words. A new line in the generator fails loudly.
const LINES: Record<string, [emojis: string[], words: string[]]> = {
  'coffee? ☕️': [['☕'], ['coffee']],
  'coffee after class?': [[], ['coffee', 'class']],
  'I need coffee so badly 😭': [['😭'], ['need', 'coffee', 'badly']],
  'coffee first, then we talk': [[], ['coffee', 'first', 'talk']],
  'you owe me a coffee 😌': [['😌'], ['owe', 'coffee']],
  'are you awake': [[], ['awake']],
  'look at this 😂': [['😂'], ['look']],
  'I am crying 😂😂😂': [['😂', '😂', '😂'], ['crying']],
  'no way!!': [[], ['way']],
  'tell me everything 👀': [['👀'], ['tell', 'everything']],
  'ok I am on my way 🏃‍♀️': [['🏃‍♀️'], ['way']],
  'five minutes, promise': [[], ['five', 'minutes', 'promise']],
  'that was so funny 😂': [['😂'], ['funny']],
  'miss you 🥹': [['🥹'], ['miss']],
  'proud of you ❤️': [['❤️'], ['proud']],
  'you got this 💪🏽': [['💪🏽'], []],
  'good night 🌙': [['🌙'], ['good', 'night']],
  'good morning ☀️': [['☀️'], ['good', 'morning']],
  'did you eat?': [[], ['eat']],
  'matcha or coffee': [[], ['matcha', 'coffee']],
  'the deadline is tomorrow 🙃': [['🙃'], ['deadline', 'tomorrow']],
  'movie on Friday? 🍿': [['🍿'], ['movie', 'friday']],
  'happy for you 🥳': [['🥳'], ['happy']],
  'call me when you can': [[], ['call']],
  'сәлем! қалайсың? 🌷': [['🌷'], ['сәлем']],
  'кофе ішеміз бе? ☕️': [['☕'], ['кофе', 'ішеміз']],
  'жарайды 👍🏽': [['👍🏽'], []],
  'рахмет, жаным ❤️': [['❤️'], ['рахмет', 'жаным']],
  'ты где? 🤔': [['🤔'], []],
  'всё, выхожу 🚕': [['🚕'], ['выхожу']],
  'это гениально 😂': [['😂'], ['гениально']],
  'давай завтра ✨': [['✨'], ['завтра']],
  'are you still up?? 👀': [['👀'], []],
  // Each one's own lines. A drawn out word is listed here as the word it came from.
  'DANAAAAAA look': [[], ['dana', 'look']],
  'omg bestie 🫠': [['🫠'], ['omg', 'bestie']],
  'NOOOOO WAY': [[], ['way']],
  'hahaha ok bestie': [[], ['bestie']],
  AIDAAAAAAAA: [[], ['aida']],
  'yesssss ✨': [['✨'], []],
  'ахахах это шедевр': [[], ['шедевр']],
  'пожалуйста 🥺': [['🥺'], ['пожалуйста']],
};

// Also read by hand, for the lines that have them: a typed laugh, a drawn out spelling with
// the length of its longest run of one letter and the word behind it, and a line all in
// capitals.
const MARKS: Record<string, { laugh?: string; drawn?: [string, number, string]; shout?: true }> = {
  'DANAAAAAA look': { drawn: ['danaaaaaa', 6, 'dana'] },
  'NOOOOO WAY': { drawn: ['nooooo', 5, 'no'], shout: true },
  'hahaha ok bestie': { laugh: 'hahaha' },
  AIDAAAAAAAA: { drawn: ['aidaaaaaaaa', 8, 'aida'], shout: true },
  'yesssss ✨': { drawn: ['yesssss', 5, 'yes'] },
  'ахахах это шедевр': { laugh: 'ахахах' },
};

const SENDERS: Sender[] = ['me', 'friend'];

const local = (message: Message): Date => new Date(message.timestamp + OFFSET);
const dateOf = (message: Message): string => local(message).toISOString().slice(0, 10);
const clockOf = (message: Message): string => local(message).toISOString().slice(11, 19);

function read(message: Message): [string[], string[]] {
  if (message.text === undefined) return [[], []];
  const line = LINES[message.text];
  if (!line) throw new Error(`no hand-read entry for: ${message.text}`);
  return line;
}

function tally(items: string[]): [string, number][] {
  const distinct = [...new Set(items)];
  return distinct.map((item) => [item, items.filter((other) => other === item).length]);
}

const mostFirst = (items: string[]) =>
  tally(items)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([word, count]) => ({ word, count }));

const bare = (emoji: string): string => emoji.replaceAll('\uFE0F', '');

function topFive(emojis: string[]): EmojiCount[] {
  return tally(emojis)
    .sort((a, b) => b[1] - a[1] || (bare(a[0]) < bare(b[0]) ? -1 : 1))
    .slice(0, 5)
    .map(([emoji, count]) => ({ emoji, count }));
}

function median(values: number[]): ReplyTime | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const low = sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
  const high = sorted[Math.ceil((sorted.length - 1) / 2)] ?? 0;
  return { medianSeconds: (low + high) / 2, samples: values.length };
}

export function referenceRecap(messages: Message[], from: string, to: string): RecapStats {
  const all = [...messages].sort((a, b) => a.timestamp - b.timestamp || a.id - b.id);
  const inPeriod = (message: Message) => dateOf(message) >= from && dateOf(message) < to;
  const counted = all.filter(inPeriod);
  const count = (test: (message: Message) => boolean) => counted.filter(test).length;
  const per = <T>(make: (sender: Sender) => T): PerPerson<T> => ({
    me: make('me'),
    friend: make('friend'),
  });

  // Walk the calendar one date at a time.
  let busiestDay: RecapStats['busiestDay'] = null;
  let longestStreak: RecapStats['longestStreak'] = null;
  let run: string[] = [];
  for (let day = Date.parse(from); day < Date.parse(to); day += 86_400_000) {
    const date = new Date(day).toISOString().slice(0, 10);
    const sent = count((message) => dateOf(message) === date);
    if (sent === 0) {
      run = [];
      continue;
    }
    run.push(date);
    if (!busiestDay || sent > busiestDay.count) busiestDay = { date, count: sent };
    if (!longestStreak || run.length > longestStreak.days) {
      longestStreak = { days: run.length, from: run[0] ?? date, to: date };
    }
  }

  // Cut the whole history into conversations, the previous year included.
  const conversations: Message[][] = [];
  all.forEach((message, index) => {
    const previous = all[index - 1];
    if (!previous || message.timestamp - previous.timestamp >= 6 * 3_600_000) {
      conversations.push([]);
    }
    conversations.at(-1)?.push(message);
  });
  const openers = conversations.flatMap((talk) => talk.slice(0, 1)).filter(inPeriod);
  const replies: PerPerson<number[]> = { me: [], friend: [] };
  for (const talk of conversations) {
    const part = talk.filter(inPeriod);
    part.slice(1).forEach((message, index) => {
      const previous = part[index];
      if (previous && previous.sender !== message.sender) {
        replies[message.sender].push((message.timestamp - previous.timestamp) / 1000);
      }
    });
  }

  const nightly = counted.filter((message) => clockOf(message) < '05:00:00');
  // A stable sort keeps the earliest of two equal clock times in front.
  const night = [...nightly].sort((a, b) => clockOf(b).localeCompare(clockOf(a)))[0];
  const first = counted[0];

  const emojisOf = (senders: Sender[]) =>
    counted.filter((m) => senders.includes(m.sender)).flatMap((m) => read(m)[0]);
  const topWord = tally(counted.flatMap((message) => read(message)[1])).sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  )[0];
  const saidTop = (test: (message: Message) => boolean) =>
    counted.filter(test).flatMap((m) => read(m)[1].filter((word) => word === topWord?.[0])).length;
  const activeDays = tally(counted.map(dateOf))
    .map(([date, sent]) => ({ date, count: sent }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const ofKind = (kind: Message['kind']) =>
    per((sender) => count((m) => m.kind === kind && m.sender === sender));

  const of = (sender: Sender) => counted.filter((message) => message.sender === sender);
  const wordsOf = (sender: Sender) => of(sender).flatMap((message) => read(message)[1]);
  const marksOf = (sender: Sender) => of(sender).map((message) => MARKS[message.text ?? ''] ?? {});
  const other = (sender: Sender): Sender => (sender === 'me' ? 'friend' : 'me');

  const inARow: PerPerson<number> = { me: 0, friend: 0 };
  for (const talk of conversations) {
    let row: Sender[] = [];
    for (const { sender } of talk.filter(inPeriod)) {
      row = row[0] === sender ? [...row, sender] : [sender];
      inARow[sender] = Math.max(inARow[sender], row.length);
    }
  }

  const gaps = counted.slice(1).map((message, index) => ({
    message,
    length: message.timestamp - (counted[index]?.timestamp ?? message.timestamp),
  }));
  // A stable sort keeps the earliest of two equal silences in front.
  const quiet = gaps.sort((a, b) => b.length - a.length)[0];

  const allWords = SENDERS.flatMap(wordsOf);
  const allDrawn = SENDERS.flatMap(marksOf).flatMap((mark) => (mark.drawn ? [mark.drawn] : []));
  // A content word is already counted under its own spelling; "no" and "yes" are not words
  // here, so for them only the drawn out ones show how often they came up.
  const family = (base: string) =>
    Math.max(
      allWords.filter((word) => word === base).length,
      allDrawn.filter((drawn) => drawn[2] === base).length,
    );

  return {
    words: per((sender) =>
      mostFirst(wordsOf(sender))
        .filter(({ count }) => count >= 3)
        .slice(0, 5),
    ),
    ownWord: per(
      (sender) =>
        mostFirst(wordsOf(sender)).find(
          ({ word, count }) => count >= 5 && !wordsOf(other(sender)).includes(word),
        ) ?? null,
    ),
    laughWord: per(
      (sender) =>
        mostFirst(marksOf(sender).flatMap((mark) => mark.laugh ?? [])).find(
          ({ count }) => count >= 3,
        ) ?? null,
    ),
    stretches: per((sender) => {
      const drawn = marksOf(sender).flatMap((mark) => (mark.drawn ? [mark.drawn] : []));
      const longest = drawn.filter((d) => family(d[2]) >= 3).sort((a, b) => b[1] - a[1])[0];
      return { count: drawn.length, longest: longest?.[0] ?? null };
    }),
    shouts: per((sender) => marksOf(sender).filter((mark) => mark.shout).length),
    questions: per((sender) => of(sender).filter((m) => m.text?.includes('?')).length),
    night: per((sender) => nightly.filter((message) => message.sender === sender).length),
    inARow,
    silence:
      quiet && quiet.length > 0
        ? {
            hours: Math.floor(quiet.length / 3_600_000),
            date: dateOf(quiet.message),
            brokenBy: quiet.message.sender,
          }
        : null,
    period: { from, to },
    timeZone: 'Asia/Almaty',
    total: counted.length,
    bySender: per((sender) => count((m) => m.sender === sender)),
    byMonth: Array.from({ length: 12 }, (_, month) =>
      count((m) => local(m).getUTCMonth() === month),
    ),
    // getUTCDay starts the week on Sunday.
    byWeekday: [1, 2, 3, 4, 5, 6, 0].map((day) => count((m) => local(m).getUTCDay() === day)),
    byHour: Array.from({ length: 24 }, (_, hour) => count((m) => local(m).getUTCHours() === hour)),
    firstMessage: first
      ? { timestamp: first.timestamp, date: dateOf(first), sender: first.sender }
      : null,
    activeDays,
    busiestDay,
    longestStreak,
    conversations: {
      total: openers.length,
      startedBy: per((sender) => openers.filter((m) => m.sender === sender).length),
    },
    replyTime: per((sender) => median(replies[sender])),
    latestNight: night
      ? {
          timestamp: night.timestamp,
          date: dateOf(night),
          time: clockOf(night).slice(0, 5),
          sender: night.sender,
        }
      : null,
    topEmojis: {
      overall: topFive(emojisOf(SENDERS)),
      me: topFive(emojisOf(['me'])),
      friend: topFive(emojisOf(['friend'])),
    },
    laughs: per(
      (sender) =>
        counted.filter(
          (m) => m.sender === sender && read(m)[0].some((e) => e === '😂' || e === '🤣'),
        ).length,
    ),
    topWord: topWord && topWord[1] >= 3
      ? {
          word: topWord[0],
          count: topWord[1],
          bySender: per((sender) => saidTop((m) => m.sender === sender)),
          byMonth: Array.from({ length: 12 }, (_, month) =>
            saidTop((m) => local(m).getUTCMonth() === month),
          ),
        }
      : null,
    voice: {
      count: ofKind('voice'),
      seconds: counted
        .filter((m) => m.kind === 'voice')
        .reduce((sum, m) => sum + (m.durationSeconds ?? 0), 0),
    },
    stickers: ofKind('sticker'),
    photos: ofKind('photo'),
  };
}
