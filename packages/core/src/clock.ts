import type { LocalClock } from './types.ts';

/** Throws RangeError for an unknown time zone. */
export function createLocalClock(_timeZone: string): LocalClock {
  throw new Error('not implemented');
}
