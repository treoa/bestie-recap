import type { Message, RecapAccumulator, RecapOptions, RecapStats } from './types.ts';

export function createRecap(_options: RecapOptions): RecapAccumulator {
  throw new Error('not implemented');
}

export function computeRecap(_messages: Iterable<Message>, _options: RecapOptions): RecapStats {
  throw new Error('not implemented');
}
