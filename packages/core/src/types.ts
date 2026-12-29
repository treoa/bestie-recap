// Shared data model. Only the lead changes this file.

export type Sender = 'me' | 'friend';

export type MessageKind =
  | 'text'
  | 'photo'
  | 'video'
  | 'voice'
  | 'video_note'
  | 'sticker'
  | 'gif'
  | 'file'
  | 'call'
  | 'other';

export interface Message {
  /** Unique within the chat. A second message with the same id is ignored. */
  id: number;
  /** Milliseconds since the Unix epoch, UTC. */
  timestamp: number;
  sender: Sender;
  /**
   * Adapters drop service messages before they reach core. A call is the one
   * service message they pass on, and it counts as a message everywhere.
   */
  kind: MessageKind;
  /**
   * Typed text or caption. Read once for emoji and word counts and never retained.
   * Adapters leave it out for forwarded messages: the sender did not write it.
   */
  text?: string;
  durationSeconds?: number;
}

/** Local calendar dates (YYYY-MM-DD) in the recap's time zone. `from` is included, `to` is not. */
export interface Period {
  from: string;
  to: string;
}

export interface PerPerson<T> {
  me: T;
  friend: T;
}

export interface EmojiCount {
  emoji: string;
  count: number;
}

export interface ReplyTime {
  medianSeconds: number;
  samples: number;
}

export interface DayCount {
  date: string;
  count: number;
}

export interface TopWord {
  word: string;
  count: number;
  bySender: PerPerson<number>;
  /** 12 entries, January first. */
  byMonth: number[];
}

export interface WordCount {
  word: string;
  count: number;
}

/** Words written with three or more of one letter in a row, such as "emaaaa". */
export interface Stretches {
  count: number;
  /** As typed, in lower case: the one drawn out furthest. */
  longest: string | null;
}

export interface RecapStats {
  period: Period;
  timeZone: string;
  total: number;
  bySender: PerPerson<number>;
  /** 12 entries, January first. */
  byMonth: number[];
  /** 7 entries, Monday first. */
  byWeekday: number[];
  /** 24 entries, local hour. */
  byHour: number[];
  firstMessage: { timestamp: number; date: string; sender: Sender } | null;
  /** Every local date with a message, in order. */
  activeDays: DayCount[];
  /** Ties go to the earliest date. */
  busiestDay: DayCount | null;
  /** Consecutive local days with at least one message. Ties go to the earliest run. */
  longestStreak: { days: number; from: string; to: string } | null;
  /**
   * A conversation starts when 6 hours or more have passed since the previous message.
   * One already running when the period opens is not counted as a start.
   */
  conversations: { total: number; startedBy: PerPerson<number> };
  /**
   * Within a conversation, each change of sender gives one sample: from the other
   * person's last message to the first answer. Both messages must be in the period.
   * null when that person has no samples.
   */
  replyTime: PerPerson<ReplyTime | null>;
  /**
   * Of the messages sent between 00:00:00 and 04:59:59 local, the one latest in the
   * night. `time` is "HH:MM".
   */
  latestNight: { timestamp: number; date: string; time: string; sender: Sender } | null;
  /**
   * At most 5 each, by count, then by plain string order of the emoji without U+FE0F.
   * Spellings with and without U+FE0F are one emoji. Skin tones stay distinct. A lone
   * text-style symbol such as U+2764 is returned with U+FE0F so it draws in colour.
   */
  topEmojis: { overall: EmojiCount[]; me: EmojiCount[]; friend: EmojiCount[] };
  /** Messages with a 😂 or 🤣 in them: the top-five lists can leave those out. */
  laughs: PerPerson<number>;
  /** Lower case, ё folded to е. null when no word qualifies or words are switched off. */
  topWord: TopWord | null;
  /** Voice messages only: round videos and calls are not included. */
  voice: { count: PerPerson<number>; seconds: number };
  stickers: PerPerson<number>;
  photos: PerPerson<number>;
  /**
   * Each one's five most used words. Capitals and stretched spellings count as one word.
   * These, like every word below, are empty when words are switched off.
   */
  words: PerPerson<WordCount[]>;
  /** The word one of them said most, 5 times or more, that the other never did. */
  ownWord: PerPerson<WordCount | null>;
  /** How each spells laughing most. Laughter is left out of the words above. */
  laughWord: PerPerson<WordCount | null>;
  stretches: PerPerson<Stretches>;
  /** Messages all in capitals, with three letters or more. */
  shouts: PerPerson<number>;
  /** Messages with a question mark, one inside a link aside. */
  questions: PerPerson<number>;
  /** Messages sent from 00:00 to 04:59 local. */
  night: PerPerson<number>;
  /** The most messages one sent in a row, within one conversation. */
  inARow: PerPerson<number>;
  /** The longest wait between two messages of the period, and who ended it. */
  silence: { hours: number; date: string; brokenBy: Sender } | null;
}

/** Story cards in the order they are shown. Core decides which have enough data. */
export type CardId =
  | 'firstMessage'
  | 'totals'
  | 'days'
  | 'months'
  | 'busiestDay'
  | 'streak'
  | 'rhythm'
  | 'latestNight'
  | 'starters'
  | 'replyTime'
  | 'silence'
  | 'quiz'
  | 'versus'
  | 'habits'
  | 'emojis'
  | 'topWord'
  | 'words'
  | 'stretch'
  | 'voice'
  | 'media';

export interface RecapOptions {
  period: Period;
  /** IANA name, for example "Asia/Almaty". */
  timeZone: string;
  /** Default true. The bot switches it off. */
  countWords?: boolean;
}

export type AddResult = 'counted' | 'duplicate' | 'before-period' | 'after-period';

/**
 * Messages may arrive in any order (the web app reads newest first, the bot oldest
 * first) and the result is the same. Pass in the last message before the period too:
 * it is used only to decide whether the first conversation started inside the period.
 */
export interface RecapAccumulator {
  add(message: Message): AddResult;
  finish(): RecapStats;
}

export interface LocalTime {
  /** YYYY-MM-DD */
  date: string;
  year: number;
  /** 1 to 12 */
  month: number;
  day: number;
  /** 0 is Monday */
  weekday: number;
  hour: number;
  minute: number;
  second: number;
}

export type LocalClock = (timestamp: number) => LocalTime;
