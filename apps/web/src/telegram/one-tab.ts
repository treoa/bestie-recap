// Only one tab connects at a time. Telegram revokes a key used over two connections at once
// (AUTH_KEY_DUPLICATED, core.telegram.org/api/errors), and every tab would use the same saved key.

import { GatewayError, type Gateway } from './gateway.ts';
import { loadGateway } from './load.ts';

const LOCK = 'bestie-recap-login';
/** Long enough for a connection this tab just closed to finish closing. */
const WAIT_MS = 2000;

/** Resolves once this tab has released everything it requested. */
let free: Promise<void> = Promise.resolve();

/**
 * Returns a release function, or null if another tab holds the lock. We first wait for this tab's
 * own previous connection, which may still be loading or closing, so the short timeout only
 * applies to other tabs.
 */
async function hold(): Promise<(() => void) | null> {
  const before = free;
  let done = () => {};
  free = new Promise((resolve) => {
    done = resolve;
  });
  await before;
  const release = await ask();
  if (!release) {
    done();
    return null;
  }
  return () => {
    release();
    done();
  };
}

/** The browser lock, which only another tab can hold at this point. */
function ask(): Promise<(() => void) | null> {
  // Safari before 15.4 has no Web Locks, so every tab goes ahead there.
  if (!('locks' in navigator)) return Promise.resolve(() => {});
  const patience = new AbortController();
  const timer = setTimeout(() => {
    patience.abort();
  }, WAIT_MS);
  return new Promise((resolve) => {
    navigator.locks
      .request(LOCK, { signal: patience.signal }, () => {
        clearTimeout(timer);
        // Holds the lock until the returned promise resolves.
        return new Promise<void>((release) => {
          resolve(release);
        });
      })
      .catch(() => {
        clearTimeout(timer);
        // Only our own timeout means another tab has it. Some browsers refuse locks (e.g. site data
        // blocked), and then we carry on without one.
        resolve(patience.signal.aborted ? null : () => {});
      });
  });
}

/** Creates a gateway only if no other tab has one. Destroying it releases the lock. */
export async function loadAlone(): Promise<Gateway> {
  const release = await hold();
  if (!release) throw new GatewayError('elsewhere');
  try {
    const gateway = await loadGateway();
    return { ...gateway, destroy: () => gateway.destroy().finally(release) };
  } catch (error) {
    release();
    throw error;
  }
}
