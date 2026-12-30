// Sends the rounded totals for a new recap (the UI says so). Apart from link.ts, this is the only
// other request the app makes, and lint only allows fetch in these two files.

import type { SharedNumbers } from '@bestie/core';

/** Only builds with a server send anything, and they tell the user. */
export const sharing: boolean =
  import.meta.env.MODE === 'fake' || import.meta.env.VITE_SHARE_NUMBERS === '1';

// The server's address for builds hosted without one (GitHub Pages). vite.config.ts adds it to the
// CSP.
export const SERVER = import.meta.env.VITE_STATS_ORIGIN ?? '';

export function sendNumbers(numbers: SharedNumbers): void {
  // No retry and no error shown, the recap doesn't depend on it. The 'no-referrer' policy doesn't
  // hide the Origin header the server checks, because fetch uses 'cors' mode (Fetch standard,
  // "append a request Origin header").
  void fetch(`${SERVER}/api/stats`, {
    method: 'POST',
    // text/plain avoids a preflight; the server parses it as JSON anyway.
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(numbers),
    credentials: 'omit',
    keepalive: true,
  }).catch(() => {});
}
