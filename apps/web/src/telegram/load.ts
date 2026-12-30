import type { Gateway } from './gateway.ts';

/** Loaded at the first login step, so the demo never downloads the Telegram library. */
export async function loadGateway(): Promise<Gateway> {
  // Only the test build uses this mode; other builds drop this branch and the fake.
  if (import.meta.env.MODE === 'fake') return (await import('./fake.ts')).connect();
  return (await import('./mtcute.ts')).connect();
}
