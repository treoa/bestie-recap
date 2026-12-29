// What the screens need from Telegram, and nothing more. mtcute.ts is the real one, fake.ts
// stands in for it in tests. Every method only reads, apart from signing in and out.

import type { Message } from '@bestie/core';

/** Where the login code went. */
export type CodeRoute =
  | 'app'
  | 'sms'
  | 'call'
  | 'flash_call'
  | 'missed_call'
  | 'email'
  | 'fragment'
  | 'word'
  | 'other';

export interface SentCode {
  route: CodeRoute;
  /** Where a resend would go, null when none is offered. */
  next: CodeRoute | null;
  /** Seconds before a resend is allowed. */
  wait: number;
}

export interface Friend {
  id: number;
  /** As saved in the user's contacts. */
  name: string;
  firstName: string;
  /** Without the @. Tells namesakes apart. */
  username: string | null;
}

/** One step of the listing: whom it added, and how far it has got. */
export interface Listing {
  friends: Friend[];
  /** Chats looked at so far, of every kind. */
  checked: number;
  /** People left out so far because their chat holds nothing but "joined Telegram". */
  joinedOnly: number;
  /** Chats so far that the library could not make sense of, and were skipped. */
  unreadable: number;
}

export interface SearchResult {
  friends: Friend[];
  /** Set when part of the search failed, so someone may be missing. */
  problem: GatewayError | null;
}

export interface Cursor {
  id: number;
  date: number;
}

export interface HistoryPage {
  /** Newest first. Service messages other than calls are already left out. */
  messages: Message[];
  /** Pass back for the next older page, null when there is none. */
  next: Cursor | null;
  /** Some of them are set to delete themselves. */
  temporary?: boolean;
}

export type Failure =
  | 'phone-invalid'
  | 'phone-banned'
  | 'no-account'
  | 'code-invalid'
  | 'code-expired'
  | 'no-resend'
  | 'password-invalid'
  | 'email-setup'
  | 'flood'
  | 'session-lost'
  | 'elsewhere'
  | 'clock'
  | 'network'
  | 'unknown';

export class GatewayError extends Error {
  readonly failure: Failure;
  /** For 'flood': how long Telegram asked for, 0 when it did not say. */
  readonly seconds: number;
  /** Telegram's error name, shown for failures we have no sentence for. */
  readonly code: string;

  constructor(failure: Failure, detail: { seconds?: number; code?: string } = {}) {
    super(failure);
    this.name = 'GatewayError';
    this.failure = failure;
    this.seconds = detail.seconds ?? 0;
    this.code = detail.code ?? '';
  }
}

/** Which reading a pause holds up: the list of chats, or the chosen one. */
export type Reading = 'chats' | 'history';

export type PauseListeners = Record<Reading, (seconds: number) => void>;

/** What a login by scanned code tells the screen as it goes. */
export interface ScanEvents {
  /** A link to draw as a QR code. A new one comes each time the last runs out. */
  onCode: (link: string) => void;
  /** A phone has scanned it, and the login is being finished. */
  onScanned: () => void;
}

export interface Gateway {
  /**
   * Logs in without a number or a code: a phone that is already in scans a QR code. Waits
   * for that until `signal` aborts.
   */
  scanIn(events: ScanEvents, signal: AbortSignal): Promise<'password' | 'signed-in'>;
  sendCode(phone: string): Promise<SentCode | 'password' | 'signed-in'>;
  resendCode(): Promise<SentCode>;
  signIn(code: string): Promise<'password' | 'signed-in'>;
  passwordHint(): Promise<string | null>;
  checkPassword(password: string): Promise<void>;
  /** The login as text that importLogin() takes. It is a key to the whole account. */
  exportLogin(): Promise<string>;
  /** Takes up a login exported earlier. Nothing is sent. */
  importLogin(key: string): Promise<void>;
  /** Asks Telegram whose login this is, which fails when it has been ended. */
  checkLogin(): Promise<void>;
  /** The signed-in user's first name. */
  myName(): string;
  /** The account's number, known once signed in or checked. */
  myId(): number;
  /**
   * People with a private chat that has messages since `since`, in batches: the main list
   * newest first, then the archive.
   */
  friends(since: number): AsyncIterable<Listing>;
  /** Those Telegram rates as the ones you message most, best first. Empty if it keeps no rating. */
  frequent(): Promise<Friend[]>;
  /**
   * People among your contacts and chats whose name or username matches. Fails outright
   * only when the session is gone: anything else comes back as `problem`.
   */
  search(query: string): Promise<SearchResult>;
  history(friendId: number, cursor: Cursor | null): Promise<HistoryPage>;
  /** Called with the seconds whenever that reading pauses for Telegram, then resumes. */
  onPause(during: Reading, listener: (seconds: number) => void): void;
  logOut(): Promise<void>;
  destroy(): Promise<void>;
}
