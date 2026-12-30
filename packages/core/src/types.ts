// Shared data model.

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
  /** Unique within a chat. Repeated ids are ignored. */
  id: number;
  /** Milliseconds since the Unix epoch, UTC. */
  timestamp: number;
  sender: Sender;
  /** Adapters drop service messages, except calls, which count as messages. */
  kind: MessageKind;
  /**
   * Message text or caption. Used once for emoji and word counts and never kept. Adapters leave it
   * out for forwarded messages.
   */
  text?: string;
  durationSeconds?: number;
}

/** Local dates (YYYY-MM-DD) in the recap's time zone. `from` is inclusive, `to` is exclusive. */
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

/** Words with three or more of the same letter in a row, like "emaaaa". */
export interface Stretches {
  count: number;
  /** The most stretched one, lower-cased, as typed. */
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
  /** Every local date that has a message, in order. */
  activeDays: DayCount[];
  /** Ties go to the earlier date. */
  busiestDay: DayCount | null;
  /** Consecutive local days with at least one message. Ties go to the earlier run. */
  longestStreak: { days: number; from: string; to: string } | null;
  /**
   * A new conversation starts after 6 or more hours of silence. A conversation already going when
   * the period starts isn't counted.
   */
  conversations: { total: number; startedBy: PerPerson<number> };
  /**
   * One sample each time the sender changes within a conversation: the time from the other
   * person's last message to the reply. Both messages must be in the period. Null if there are no
   * samples.
   */
  replyTime: PerPerson<ReplyTime | null>;
  /**
   * The message sent latest in the night, among those from 00:00 to 04:59 local. `time` is
   * "HH:MM".
   */
  latestNight: { timestamp: number; date: string; time: string; sender: Sender } | null;
  /**
   * Up to 5 each, sorted by count, then by the emoji string without U+FE0F. Both spellings (with
   * and without U+FE0F) count as one emoji; skin tones count separately. Text-style symbols like
   * U+2764 are returned with U+FE0F so they show in colour.
   */
  topEmojis: { overall: EmojiCount[]; me: EmojiCount[]; friend: EmojiCount[] };
  /** Messages containing 😂 or 🤣. The top-five lists can leave those two out. */
  laughs: PerPerson<number>;
  /** Lower case, with ё folded to е. Null if no word qualifies or word counting is off. */
  topWord: TopWord | null;
  /** Voice messages only, not round videos or calls. */
  voice: { count: PerPerson<number>; seconds: number };
  stickers: PerPerson<number>;
  photos: PerPerson<number>;
  /**
   * Each person's top five words. Different capitals and stretched spellings count as the same
   * word. All word fields are empty when word counting is off.
   */
  words: PerPerson<WordCount[]>;
  /** A word one person used 5 or more times that the other never used. */
  ownWord: PerPerson<WordCount | null>;
  /** How each person usually writes laughter. Laughter is excluded from the word lists. */
  laughWord: PerPerson<WordCount | null>;
  stretches: PerPerson<Stretches>;
  /** Messages written entirely in capitals, with at least three letters. */
  shouts: PerPerson<number>;
  /** Messages containing a question mark, not counting ones inside links. */
  questions: PerPerson<number>;
  /** Messages sent from 00:00 to 04:59 local. */
  night: PerPerson<number>;
  /** Longest run of messages from one person within a conversation. */
  inARow: PerPerson<number>;
  /** Longest gap between two messages in the period, and who broke it. */
  silence: { hours: number; date: string; brokenBy: Sender } | null;
}

/** Story cards in display order. core decides which have enough data. */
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
  /** IANA name, e.g. "Asia/Almaty". */
  timeZone: string;
  /** Defaults to true. The bot turns it off. */
  countWords?: boolean;
}

export type AddResult = 'counted' | 'duplicate' | 'before-period' | 'after-period';

/**
 * Messages can be added in any order (the web app reads newest first, the bot oldest first). Also
 * pass the last message before the period: it's only used to decide whether the first conversation
 * started inside the period.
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
