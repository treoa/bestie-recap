// Finished recaps stored on this device, so a chat doesn't need reading twice. Each entry has two
// first names and the counts, including each person's most used words. No messages (messages.ts
// handles those) and nothing about the login (telegram/kept-login.ts). Lint only allows
// localStorage here and there.

import { computeRecap, type RecapStats } from '@bestie/core';
import { storyPages } from './cards/pages.ts';
import type { Recap } from './demo.ts';
import { forgetAllMessages, forgetMessages, keepsMessages, type Chat } from './messages.ts';

const KEY = 'bestie-recap';
/** Entries from an older build, waiting to be recounted from stored messages. */
const ASIDE = 'bestie-recap-old';
/** Bump when the meaning of a figure changes. Missing figures are detected by name anyway. */
export const VERSION = 2;
const MOST = 12;

export interface Saved {
  savedAt: number;
  me: string;
  friend: string;
  stats: RecapStats;
  /** The encrypted copy this device uploaded, and the `savedAt` of the recap in it. */
  /** True if the copy includes the messages. */
  online?: {
    link: string;
    of: number;
    whole?: boolean;
    /** Can delete the copy but not read it. This is what's left of a whole link after logout. */
    erase?: string;
  };
}

/** An entry as stored, in whatever shape an older build used. */
type Old = Partial<Saved> & { friend: string };

// Entries missing a figure are dropped rather than patched, since a card would break on them.
const FIGURES = Object.keys(
  computeRecap([], { period: { from: '2026-01-01', to: '2027-01-01' }, timeZone: 'UTC' }),
);

function isSaved(value: unknown): value is Saved {
  const entry = value as Partial<Saved> | null;
  const stats = entry?.stats as Partial<RecapStats> | null | undefined;
  // One broken entry shouldn't hide the others, or the next save would overwrite them.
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

/** Newest first. Empty if there's nothing, or storage is unavailable or corrupted. */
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
    // Written by a newer version of the app while this tab was open, so leave it alone.
    if (typeof kept?.version === 'number' && kept.version > VERSION) return [];
    if (Array.isArray(kept?.recaps)) all = kept.recaps;
    if (kept?.version === VERSION) found = all.filter(isSaved);
  } catch {
    // We can't read this version any more, so it's removed below.
  }
  // We don't keep what we can't show, since nobody could see or delete it. If messages are kept,
  // set it aside to be recounted.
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
    // Then whatever can't be shown is lost, as it would be without stored messages.
  }
}

/** True if a newer version of the app has written data we shouldn't replace. */
function newer(): boolean {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { version?: unknown } | null;
    return typeof kept?.version === 'number' && kept.version > VERSION;
  } catch {
    return false;
  }
}

/** False if nothing was stored: storage full or blocked, or data from a newer version. */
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

/** This chat has been recounted or deleted, so an older build's entry mustn't come back. */
function supersede(entry: Saved): void {
  const waiting = aside();
  const rest = waiting.filter(
    (old) => old.friend !== entry.friend || firstOf(old) !== firstOf(entry),
  );
  if (rest.length !== waiting.length) setAside(rest);
}

/** For builds that don't keep messages: there's nothing to recount from. */
export function dropSetAside(): void {
  if (aside().length > 0) setAside([]);
}

/** Messages are only kept for saved recaps, including those waiting to be recounted. */
function prune(): void {
  // Recaps from a newer build aren't listed here, so don't delete their messages.
  if (newer()) return;
  void forgetMessages((chat: Chat) => {
    const saved: Old[] = [...listSaved(), ...aside()];
    return !saved.some((entry) => chat.name === entry.friend && chat.first === firstOf(entry));
  });
}

// Two friends can share a first name, but their first message of the year will differ.
const sameChat = (a: Saved, b: Saved) =>
  a.friend === b.friend && a.stats.firstMessage?.timestamp === b.stats.firstMessage?.timestamp;

const asEntry = (recap: Pick<Recap, 'me' | 'friend' | 'stats'>, savedAt: number): Saved => ({
  savedAt,
  me: recap.me,
  friend: recap.friend,
  stats: recap.stats,
});

/** The saved entry for this chat, if any. */
export function savedFor(recap: Pick<Recap, 'me' | 'friend' | 'stats'>): Saved | undefined {
  const entry = asEntry(recap, 0);
  return listSaved().find((kept) => sameChat(kept, entry));
}

/** The saved entry with exactly these figures, if any. */
export function savedCopy(recap: Pick<Recap, 'me' | 'friend' | 'stats'>): Saved | undefined {
  const entry = savedFor(recap);
  return entry && JSON.stringify(entry.stats) === JSON.stringify(recap.stats) ? entry : undefined;
}

/** True if saving another chat would drop the oldest recap. */
export const isFull = (): boolean => listSaved().length >= MOST;

/** Saves a recap, replacing an earlier one for the same chat. */
export function keep(recap: Recap, now = Date.now()): boolean {
  const entry = asEntry(recap, now);
  const earlier = savedFor(recap);
  // Keep track of the earlier online copy, so it can still be deleted.
  if (earlier?.online) entry.online = earlier.online;
  const done = write(
    [entry, ...listSaved().filter((kept) => !sameChat(kept, entry))].slice(0, MOST),
  );
  if (done) {
    supersede(entry);
    // The oldest entry may have been dropped.
    prune();
  }
  return done;
}

/** Records the online copy of an entry, or clears it if `undefined`. */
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

/**
 * On logout, don't leave a link that opens the whole chat for the next person using this browser.
 */
export function forgetWholeLinks(): void {
  const recaps = listSaved();
  if (recaps.some((entry) => entry.online?.whole)) write(recaps.map(withoutWholeLink));
  // Entries waiting to be recounted keep their links too, so clean those as well.
  const waiting = aside();
  if (waiting.some((entry) => entry.online?.whole)) setAside(waiting.map(withoutWholeLink));
}

export function forgetAll(): boolean {
  dropSetAside();
  void forgetAllMessages();
  return write([]);
}

/**
 * Recounts entries an older build saved that this one can't show. `count` returns 'none' if there
 * are no stored messages (the entry is removed) or 'failed' (retry next visit). Returns true if
 * any recap came back.
 */
export async function recountSaved(
  count: (name: string, first: number | null) => Promise<RecapStats | 'none' | 'failed'>,
): Promise<boolean> {
  listSaved();
  const waitingNow = aside();
  // Nothing to do, and pruning would create an empty database for new visitors.
  if (waitingNow.length === 0) return false;
  let back = false;
  for (const old of waitingNow) {
    const counted = await count(old.friend, firstOf(old));
    if (counted === 'failed') continue;
    // Re-read, since it may have been deleted while we were counting, here or in another tab.
    const waiting = aside();
    const current = waiting.find(
      ({ friend, savedAt }) => friend === old.friend && savedAt === old.savedAt,
    );
    if (!current) continue;
    const rest = waiting.filter((other) => other !== current);
    // Use the current entry, since a logout may have removed its link.
    const entry: unknown = { ...current, stats: counted };
    const shown = listSaved();
    // A newer recap of the same chat wins.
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
