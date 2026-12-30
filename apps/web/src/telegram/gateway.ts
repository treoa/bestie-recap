// Everything the UI needs from Telegram. mtcute.ts is the real implementation, fake.ts is for
// tests. Apart from signing in and out, nothing writes to the account.

import type { Message } from '@bestie/core';

/** Where the login code was sent. */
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
  /** Where a resend would go, or null if not offered. */
  next: CodeRoute | null;
  /** Seconds until resend is allowed. */
  wait: number;
}

export interface Friend {
  id: number;
  /** Name as saved in the user's contacts. */
  name: string;
  firstName: string;
  /** Without the @. Helps tell people with the same name apart. */
  username: string | null;
}

/** One batch of the chat list: the people added and the progress so far. */
export interface Listing {
  friends: Friend[];
  /** Chats checked so far, of any type. */
  checked: number;
  /** People skipped so far because the chat only has "joined Telegram". */
  joinedOnly: number;
  /** Chats skipped so far because the library couldn't parse them. */
  unreadable: number;
}

export interface SearchResult {
  friends: Friend[];
  /** Set if part of the search failed, so results may be incomplete. */
  problem: GatewayError | null;
}

export interface Cursor {
  id: number;
  date: number;
}

export interface HistoryPage {
  /** Newest first. Service messages other than calls are already removed. */
  messages: Message[];
  /** Cursor for the next older page, or null at the end. */
  next: Cursor | null;
  /** Some messages in this page are set to auto-delete. */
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
  /** For 'flood': the wait Telegram asked for, or 0 if it didn't say. */
  readonly seconds: number;
  /** Telegram's error name, shown for errors we don't have a message for. */
  readonly code: string;

  constructor(failure: Failure, detail: { seconds?: number; code?: string } = {}) {
    super(failure);
    this.name = 'GatewayError';
    this.failure = failure;
    this.seconds = detail.seconds ?? 0;
    this.code = detail.code ?? '';
  }
}

/** Which operation is waiting: listing chats or reading one. */
export type Reading = 'chats' | 'history';

export type PauseListeners = Record<Reading, (seconds: number) => void>;

/** Progress events for a QR login. */
export interface ScanEvents {
  /** A URL to show as a QR code. A new one arrives when the old one expires. */
  onCode: (link: string) => void;
  /** The code was scanned and login is finishing. */
  onScanned: () => void;
}

export interface Gateway {
  /**
   * QR login: an already logged-in phone scans the code, no number or SMS code needed. Waits until
   * `signal` aborts.
   */
  scanIn(events: ScanEvents, signal: AbortSignal): Promise<'password' | 'signed-in'>;
  sendCode(phone: string): Promise<SentCode | 'password' | 'signed-in'>;
  resendCode(): Promise<SentCode>;
  signIn(code: string): Promise<'password' | 'signed-in'>;
  passwordHint(): Promise<string | null>;
  checkPassword(password: string): Promise<void>;
  /** The session as a string that importLogin() accepts. It gives full access to the account. */
  exportLogin(): Promise<string>;
  /** Loads a previously exported session. Sends nothing. */
  importLogin(key: string): Promise<void>;
  /** Asks Telegram who this session belongs to. Fails if it was revoked. */
  checkLogin(): Promise<void>;
  /** The signed-in user's first name. */
  myName(): string;
  /** The account id, available after sign-in or a check. */
  myId(): number;
  /**
   * Yields people with a private chat that has messages since `since`, in batches: main chat list
   * first (newest first), then the archive.
   */
  friends(since: number): AsyncIterable<Listing>;
  /** Telegram's "frequent contacts" ranking, best first. Empty if it's turned off. */
  frequent(): Promise<Friend[]>;
  /**
   * Searches contacts and chats by name or username. Only fails if the session is gone; other
   * errors are returned in `problem`.
   */
  search(query: string): Promise<SearchResult>;
  history(friendId: number, cursor: Cursor | null): Promise<HistoryPage>;
  /** Called with the number of seconds whenever reading pauses for a flood wait. */
  onPause(during: Reading, listener: (seconds: number) => void): void;
  logOut(): Promise<void>;
  destroy(): Promise<void>;
}
