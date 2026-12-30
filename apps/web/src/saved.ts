// Finished recaps kept on this device, so that a chat need not be read twice. An entry
// holds two first names and the counts, which include each one's most used words. Never
// messages, which messages.ts keeps apart, and nothing of the login, which
// telegram/kept-login.ts does. Lint allows localStorage here and there alone.

import { computeRecap, type RecapStats } from '@bestie/core';
import { storyPages } from './cards/pages.ts';
import type { Recap } from './demo.ts';
import { forgetAllMessages, forgetMessages, keepsMessages, type Chat } from './messages.ts';

const KEY = 'bestie-recap';
/** Entries an earlier build saved, waiting to be counted again from their kept messages. */
const ASIDE = 'bestie-recap-old';
/** Raised when a figure changes meaning. A missing one is caught by its name anyway. */
export const VERSION = 2;
const MOST = 12;

export interface Saved {
  savedAt: number;
  me: string;
  friend: string;
  stats: RecapStats;
  /** The locked copy this device put online, and the `savedAt` of the count it holds. */
  /** With `whole`, the copy carries the messages too. */
  online?: {
    link: string;
    of: number;
    whole?: boolean;
    /** Deletes the copy without reading it: what stays of a whole link after a log out. */
    erase?: string;
  };
}

/** An entry as it was written, in whatever shape an earlier build gave it. */
type Old = Partial<Saved> & { friend: string };

// An entry from before a figure existed is dropped, not patched: a card would break on it.
const FIGURES = Object.keys(
  computeRecap([], { period: { from: '2026-01-01', to: '2027-01-01' }, timeZone: 'UTC' }),
);

function isSaved(value: unknown): value is Saved {
  const entry = value as Partial<Saved> | null;
  const stats = entry?.stats as Partial<RecapStats> | null | undefined;
  // One spoiled entry must not hide the others, or the next save would write over them.
  return (
    typeof entry?.savedAt === 'number' &&
    !Number.isNaN(new Date(entry.savedAt).getTime()) &&
    typeof entry.me === 'string' &&
    typeof entry.friend === 'string' &&
    typeof stats === 'object' &&
    stats !== null &&
    FIGURES.every((figure) => figure in stats) &&
    typeof stats.total === 'number' &&
    Array.isArray(stats.activeDays)
  );
}

/** Newest first. Empty when there is nothing, or storage is shut or spoiled. */
export function listSaved(): Saved[] {
  let text: string | null;
  try {
    text = localStorage.getItem(KEY);
  } catch {
    return [];
  }
  if (text === null) return [];
  let all: unknown[] = [];
  let found: Saved[] = [];
  try {
    const kept = JSON.parse(text) as { version?: unknown; recaps?: unknown } | null;
    // Saved by a newer copy of the app, with this tab left open: not ours to delete.
    if (typeof kept?.version === 'number' && kept.version > VERSION) return [];
    if (Array.isArray(kept?.recaps)) all = kept.recaps;
    if (kept?.version === VERSION) found = all.filter(isSaved);
  } catch {
    // Not ours to read any more: it goes, below.
  }
  // What cannot be shown is not kept: nobody could see it or delete it. Where messages are
  // kept it is set aside first, to be counted again from them.
  if (found.length === 0 || found.length !== all.length) {
    if (keepsMessages) {
      const shown: unknown[] = found;
      const rest = all.filter((entry) => !shown.includes(entry));
      if (rest.length > 0) setAside([...aside(), ...rest]);
    }
    write(found);
  }
  return found;
}

function aside(): Old[] {
  try {
    const kept = JSON.parse(localStorage.getItem(ASIDE) ?? '[]') as unknown;
    if (!Array.isArray(kept)) return [];
    return (kept as (Partial<Old> | null)[]).filter(
      (entry): entry is Old => typeof entry?.friend === 'string',
    );
  } catch {
    return [];
  }
}

function setAside(entries: unknown[]): void {
  try {
    if (entries.length === 0) localStorage.removeItem(ASIDE);
    else localStorage.setItem(ASIDE, JSON.stringify(entries));
  } catch {
    // Then what could not be shown is gone, as it would be without kept messages.
  }
}

/** True when a newer copy of the app has written: its data is not ours to replace. */
function newer(): boolean {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { version?: unknown } | null;
    return typeof kept?.version === 'number' && kept.version > VERSION;
  } catch {
    return false;
  }
}

/** False when nothing was stored: a full or private browser, or a newer app's data. */
function write(recaps: Saved[]): boolean {
  if (newer()) return false;
  try {
    if (recaps.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ version: VERSION, recaps }));
    return true;
  } catch {
    return false;
  }
}

const firstOf = (entry: Old) => entry.stats?.firstMessage?.timestamp ?? null;

/** Counted or deleted since, so an earlier build's entry for this chat must not come back. */
function supersede(entry: Saved): void {
  const waiting = aside();
  const rest = waiting.filter(
    (old) => old.friend !== entry.friend || firstOf(old) !== firstOf(entry),
  );
  if (rest.length !== waiting.length) setAside(rest);
}

/** For a build that keeps no messages, after one that did: nothing is left to count from. */
export function dropSetAside(): void {
  if (aside().length > 0) setAside([]);
}

/** Messages are kept for saved recaps alone, those waiting to be counted again included. */
function prune(): void {
  // A newer build's recaps are not listed here, and their messages are not ours to delete.
  if (newer()) return;
  void forgetMessages((chat: Chat) => {
    const saved: Old[] = [...listSaved(), ...aside()];
    return !saved.some((entry) => chat.name === entry.friend && chat.first === firstOf(entry));
  });
}

// Two friends may share a first name, but not the second their year began.
const sameChat = (a: Saved, b: Saved) =>
  a.friend === b.friend && a.stats.firstMessage?.timestamp === b.stats.firstMessage?.timestamp;

const asEntry = (recap: Pick<Recap, 'me' | 'friend' | 'stats'>, savedAt: number): Saved => ({
  savedAt,
  me: recap.me,
  friend: recap.friend,
  stats: recap.stats,
});

/** The saved entry for this recap's chat, if there is one. */
export function savedFor(recap: Pick<Recap, 'me' | 'friend' | 'stats'>): Saved | undefined {
  const entry = asEntry(recap, 0);
  return listSaved().find((kept) => sameChat(kept, entry));
}

/** The saved entry holding this very count, if there is one. */
export function savedCopy(recap: Pick<Recap, 'me' | 'friend' | 'stats'>): Saved | undefined {
  const entry = savedFor(recap);
  return entry && JSON.stringify(entry.stats) === JSON.stringify(recap.stats) ? entry : undefined;
}

/** True when saving another chat would push out the oldest recap. */
export const isFull = (): boolean => listSaved().length >= MOST;

/** Saves the recap, replacing an earlier count of the same chat. */
export function keep(recap: Recap, now = Date.now()): boolean {
  const entry = asEntry(recap, now);
  const earlier = savedFor(recap);
  // The earlier count's copy stays known, so that it can still be deleted.
  if (earlier?.online) entry.online = earlier.online;
  const done = write(
    [entry, ...listSaved().filter((kept) => !sameChat(kept, entry))].slice(0, MOST),
  );
  if (done) {
    supersede(entry);
    // The oldest may have been pushed out.
    prune();
  }
  return done;
}

/** Notes, or with `undefined` forgets, the online copy of a saved entry. */
export function setOnline(entry: Saved, online: Saved['online']): boolean {
  return write(
    listSaved().map((kept) => {
      if (!sameChat(kept, entry)) return kept;
      const { savedAt, me, friend, stats } = kept;
      return online ? { savedAt, me, friend, stats, online } : { savedAt, me, friend, stats };
    }),
  );
}

export function forget(entry: Saved): boolean {
  const done = write(listSaved().filter((kept) => !sameChat(kept, entry)));
  supersede(entry);
  prune();
  return done;
}

function withoutWholeLink<T extends { online?: Saved['online'] }>(entry: T): T {
  const { online } = entry;
  if (!online?.whole) return entry;
  if (online.erase) return { ...entry, online: { link: online.erase, of: online.of } };
  const copy = { ...entry };
  delete copy.online;
  return copy;
}

/** A link that opens the whole chat must not stay behind for whoever uses the browser next. */
export function forgetWholeLinks(): void {
  const recaps = listSaved();
  if (recaps.some((entry) => entry.online?.whole)) write(recaps.map(withoutWholeLink));
  // Those waiting to be counted again come back with whatever they carry.
  const waiting = aside();
  if (waiting.some((entry) => entry.online?.whole)) setAside(waiting.map(withoutWholeLink));
}

export function forgetAll(): boolean {
  dropSetAside();
  void forgetAllMessages();
  return write([]);
}

/**
 * Counts again what an earlier build saved and this one cannot show. `count` answers 'none'
 * when nothing is kept for the chat, and the entry goes; after 'failed' it waits for the
 * next visit. True when a recap came back.
 */
export async function recountSaved(
  count: (name: string, first: number | null) => Promise<RecapStats | 'none' | 'failed'>,
): Promise<boolean> {
  listSaved();
  const waitingNow = aside();
  // Nothing to do, and pruning would only make an empty database for a first visitor.
  if (waitingNow.length === 0) return false;
  let back = false;
  for (const old of waitingNow) {
    const counted = await count(old.friend, firstOf(old));
    if (counted === 'failed') continue;
    // Read again: it may have been deleted while it was counted, here or in another tab.
    const waiting = aside();
    const current = waiting.find(
      ({ friend, savedAt }) => friend === old.friend && savedAt === old.savedAt,
    );
    if (!current) continue;
    const rest = waiting.filter((other) => other !== current);
    // As it is now: a log out meanwhile may have taken its link.
    const entry: unknown = { ...current, stats: counted };
    const shown = listSaved();
    // A newer count of the same chat wins.
    if (isSaved(entry) && !shown.some((kept) => sameChat(kept, entry))) {
      const next = [...shown, entry].sort((a, b) => b.savedAt - a.savedAt).slice(0, MOST);
      if (!write(next)) continue;
      back = true;
    }
    setAside(rest);
  }
  prune();
  return back;
}

export const toRecap = ({ me, friend, stats }: Saved): Recap => ({
  me,
  friend,
  stats,
  cards: storyPages(stats),
  demo: false,
});
