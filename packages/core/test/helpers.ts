import type { Message, Sender } from '../src/types.ts';

/** Fisher-Yates with a fixed seed, so a failing order can be reproduced. */
export function shuffled<T>(items: readonly T[], seed: number): T[] {
  const result = [...items];
  let state = seed;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((state / 4294967296) * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

/** A message at an ISO time that carries its own offset or Z. */
export function at(
  id: number,
  iso: string,
  sender: Sender = 'me',
  extra: Partial<Omit<Message, 'id' | 'timestamp' | 'sender'>> = {},
): Message {
  return { id, timestamp: Date.parse(iso), sender, kind: 'text', ...extra };
}
