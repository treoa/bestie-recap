import type { CardId, RecapStats } from './types.ts';

/** The cards with enough data to show, in display order. */
export function availableCards(_stats: RecapStats): CardId[] {
  throw new Error('not implemented');
}
