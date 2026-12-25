import { createLocalClock, createRecap, type RecapOptions, type RecapStats } from '@bestie/core';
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

/**
 * Reads one chat from the newest message back to the start of the period. Text goes into
 * the counts and is let go: no list of messages is built up.
 */
export async function readYear(
  gateway: Gateway,
  friendId: number,
  options: RecapOptions,
  onProgress: (progress: Progress) => void,
  signal: AbortSignal,
): Promise<RecapStats> {
  const recap = createRecap(options);
  const clock = createLocalClock(options.timeZone);
  const progress: Progress = { read: 0, month: 12, pausedUntil: 0 };
  gateway.onPause('history', (seconds) => {
    onProgress({ ...progress, pausedUntil: Date.now() + seconds * 1000 });
  });

  let cursor: Cursor | null = null;
  let older = false;
  do {
    signal.throwIfAborted();
    const page: HistoryPage = await unlessCancelled(gateway.history(friendId, cursor), signal);
    for (const message of page.messages) {
      const result = recap.add(message);
      if (result === 'counted') {
        progress.read++;
        progress.month = clock(message.timestamp).month;
      }
      // One message from before is enough: it shows whether January opened mid-chat.
      if (result === 'before-period') {
        older = true;
        break;
      }
    }
    onProgress({ ...progress });
    cursor = page.next;
  } while (!older && cursor);

  return recap.finish();
}
