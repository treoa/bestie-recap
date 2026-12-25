import type { Gateway } from './gateway.ts';

/** Fetched on the first login step, so the demo never downloads the Telegram library. */
export async function loadGateway(): Promise<Gateway> {
  // Only the test build has this mode; every other build drops the branch and the fake.
  if (import.meta.env.MODE === 'fake') return (await import('./fake.ts')).connect();
  return (await import('./mtcute.ts')).connect();
}
