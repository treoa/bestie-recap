// Finished recaps kept on this device, so that a chat need not be read twice. An entry
// holds two first names and the counts, which include each one's most used words. Never
// messages, and nothing of the login, which telegram/kept-login.ts keeps apart. Lint
// allows storage in these two files alone.

import { computeRecap, type RecapStats } from '@bestie/core';
import { storyPages } from './cards/pages.ts';
import type { Recap } from './demo.ts';

const KEY = 'bestie-recap';
/** Raised when a figure changes meaning. A missing one is caught by its name anyway. */
export const VERSION = 2;
const MOST = 12;

export interface Saved {
  savedAt: number;
  me: string;
  friend: string;
  stats: RecapStats;
  /** The locked copy this device put online, and the `savedAt` of the count it holds. */
  online?: { link: string; of: number };
}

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
  let recaps: unknown[] = [];
  let found: Saved[] = [];
  try {
    const kept = JSON.parse(text) as { version?: unknown; recaps?: unknown } | null;
    // Saved by a newer copy of the app, with this tab left open: not ours to delete.
    if (typeof kept?.version === 'number' && kept.version > VERSION) return [];
    if (kept?.version === VERSION && Array.isArray(kept.recaps)) recaps = kept.recaps;
    found = recaps.filter(isSaved);
  } catch {
    // Not ours to read any more: it goes, below.
  }
  // What cannot be shown is not kept: nobody could see it or delete it.
  if (found.length === 0 || found.length !== recaps.length) write(found);
  return found;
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
  return write([entry, ...listSaved().filter((kept) => !sameChat(kept, entry))].slice(0, MOST));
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
  return write(listSaved().filter((kept) => !sameChat(kept, entry)));
}

export const forgetAll = (): boolean => write([]);

export const toRecap = ({ me, friend, stats }: Saved): Recap => ({
  me,
  friend,
  stats,
  cards: storyPages(stats),
  demo: false,
});
