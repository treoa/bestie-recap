import {
  createLocalClock,
  createRecap,
  type Message,
  type RecapOptions,
  type RecapStats,
} from '@bestie/core';
import type { Cursor, Gateway, HistoryPage } from './gateway.ts';

export interface Progress {
  /** Messages from this year read so far. */
  read: number;
  /** Month of the oldest of them, 1 to 12. 12 before anything is read. */
  month: number;
  /** When Telegram's pause ends, as milliseconds since the epoch. 0 when reading. */
  pausedUntil: number;
}

/** Settles with the page, or rejects at once on cancel even while the request hangs. */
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

/** What a read leaves to be kept, newest first. */
export interface Kept {
  messages: Message[];
  /** A message here is set to delete itself, so none of the chat may be kept. */
  temporary: boolean;
}

/**
 * Reads one chat from the newest message back to the start of the period. With `known`, the
 * messages kept from an earlier read, only what is newer than them is asked for. With
 * `keep`, what is counted is also put there, newest first; without it, text goes into the
 * counts and is let go.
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

  /** Counts one message. True once it is from before the period, which ends the reading. */
  const count = (message: Message): boolean => {
    const result = recap.add(message);
    if (result === 'counted') {
      progress.read++;
      progress.month = clock(message.timestamp).month;
    }
    // One message from before is enough: it shows whether January opened mid-chat.
    if (result === 'counted' || result === 'before-period') keep?.messages.push(message);
    return result === 'before-period';
  };
  // Ids grow as a chat goes on, so from this one down it is what we already have.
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

  // The rest of the year as it was last read: edits and deletions since are not seen.
  if (joined) {
    for (const message of known) count(message);
    onProgress({ ...progress });
  }

  return recap.finish();
}
