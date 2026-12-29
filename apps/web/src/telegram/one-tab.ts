// One tab at a time holds a connection. Telegram ends a login whose key arrives over two
// connections at once (AUTH_KEY_DUPLICATED, core.telegram.org/api/errors), and every tab
// would use the same kept key.

import { GatewayError, type Gateway } from './gateway.ts';
import { loadGateway } from './load.ts';

const LOCK = 'bestie-recap-login';
/** Long enough for a connection this tab has just let go of to finish closing. */
const WAIT_MS = 2000;

/** Settles once this tab has let go of everything it asked for so far. */
let free: Promise<void> = Promise.resolve();

/**
 * The means to let go, or null when another tab keeps holding the lock. This tab's own
 * earlier connection, which may still be loading or closing, is waited out first: only
 * another tab is what the short patience is for.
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

/** The browser's lock, which only another tab can be holding by now. */
function ask(): Promise<(() => void) | null> {
  // Safari before 15.4 has no locks, and there every tab goes ahead.
  if (!('locks' in navigator)) return Promise.resolve(() => {});
  const patience = new AbortController();
  const timer = setTimeout(() => {
    patience.abort();
  }, WAIT_MS);
  return new Promise((resolve) => {
    navigator.locks
      .request(LOCK, { signal: patience.signal }, () => {
        clearTimeout(timer);
        // Held until the promise given back here settles.
        return new Promise<void>((release) => {
          resolve(release);
        });
      })
      .catch(() => {
        clearTimeout(timer);
        // Only our own giving up means another tab. A browser may refuse locks outright, as
        // with site data blocked, and then we go on without one.
        resolve(patience.signal.aborted ? null : () => {});
      });
  });
}

/** A gateway only while no other tab has one. Destroying it lets the next tab in. */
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
