import {
  createLocalClock,
  createRecap,
  type Message,
  type RecapOptions,
  type RecapStats,
} from '@bestie/core';
import type { Cursor, Gateway, HistoryPage } from './gateway.ts';

export interface Progress {
  /** Messages counted so far. */
  read: number;
  /** Month (1-12) of the oldest one read. 12 before anything is read. */
  month: number;
  /** When a flood wait ends, in ms since the epoch. 0 while reading. */
  pausedUntil: number;
}

/** Resolves with the page, or rejects immediately on cancel even if the request is stuck. */
function unlessCancelled(page: Promise<HistoryPage>, signal: AbortSignal): Promise<HistoryPage> {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      reject(new DOMException('cancelled', 'AbortError'));
    };
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
    page.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', cancel);
    });
  });
}

/** The messages read, to be stored, newest first. */
export interface Kept {
  messages: Message[];
  /** This chat has auto-delete messages, so none of it may be stored. */
  temporary: boolean;
}

/**
 * Reads a chat from newest to oldest, back to the start of the period. With `known` (messages from
 * an earlier read), only newer ones are fetched. With `keep`, counted messages are collected
 * there, newest first; otherwise the text is only counted and dropped.
 */
export async function readYear(
  gateway: Gateway,
  friendId: number,
  options: RecapOptions,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal,
  known: readonly Message[] = [],
  keep?: Kept,
): Promise<RecapStats> {
  const recap = createRecap(options);
  const clock = createLocalClock(options.timeZone);
  const progress: Progress = { read: 0, month: 12, pausedUntil: 0 };
  gateway.onPause('history', (seconds) => {
    onProgress({ ...progress, pausedUntil: Date.now() + seconds * 1000 });
  });

  /** Counts a message. Returns true once it's from before the period, which stops reading. */
  const count = (message: Message): boolean => {
    const result = recap.add(message);
    if (result === 'counted') {
      progress.read++;
      progress.month = clock(message.timestamp).month;
    }
    // One message from before the period is enough to tell whether January started
    // mid-conversation.
    if (result === 'counted' || result === 'before-period') keep?.messages.push(message);
    return result === 'before-period';
  };
  // Ids increase over time, so from this id down we already have everything.
  const newestKnown = known.reduce((id, message) => Math.max(id, message.id), 0);

  let cursor: Cursor | null = null;
  let older = false;
  let joined = false;
  do {
    signal.throwIfAborted();
    const page: HistoryPage = await unlessCancelled(gateway.history(friendId, cursor), signal);
    if (keep && page.temporary) keep.temporary = true;
    for (const message of page.messages) {
      joined = message.id <= newestKnown;
      if (joined) break;
      older = count(message);
      if (older) break;
    }
    onProgress({ ...progress });
    cursor = page.next;
  } while (!older && !joined && cursor);

  // Use the stored messages for the rest of the year. Edits and deletions since then aren't picked
  // up.
  if (joined) {
    for (const message of known) count(message);
    onProgress({ ...progress });
  }

  return recap.finish();
}
