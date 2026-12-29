// Sends the rounded totals of a newly counted recap; the screen says that it does. The app's
// only other requests of its own are in link.ts, and lint allows fetch in these two alone.

import type { SharedNumbers } from '@bestie/core';

/** Only a copy of the site with a server behind it sends anything, and says so. */
export const sharing: boolean =
  import.meta.env.MODE === 'fake' || import.meta.env.VITE_SHARE_NUMBERS === '1';

// Set for a copy served from somewhere with no server of its own (GitHub Pages): where the
// server is. vite.config.ts lets the page reach that one address.
export const SERVER = import.meta.env.VITE_STATS_ORIGIN ?? '';

export function sendNumbers(numbers: SharedNumbers): void {
  // No retry and nothing shown: the recap does not depend on it. The page's 'no-referrer'
  // policy does not blank the origin the server checks, as fetch uses 'cors' mode (Fetch
  // standard, "append a request Origin header").
  void fetch(`${SERVER}/api/stats`, {
    method: 'POST',
    // A content type that needs no preflight when the server is another origin. The server
    // reads the body as JSON whatever it is called.
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify(numbers),
    credentials: 'omit',
    keepalive: true,
  }).catch(() => {});
}
