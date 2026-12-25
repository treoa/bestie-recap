import { describe, expect, it } from 'vitest';

import { availableCards, computeRecap, createRecap, type Message } from '../src/index.ts';
import { expected, expectedCards, messages, options } from './fixture.ts';
import { shuffled } from './helpers.ts';

describe('the hand-checked fixture', () => {
  it('matches every number', () => {
    expect(computeRecap(messages, options)).toEqual(expected);
  });

  it('gives the same result newest first', () => {
    expect(computeRecap(messages.toReversed(), options)).toEqual(expected);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('gives the same result shuffled with seed %i', (seed) => {
    expect(computeRecap(shuffled(messages, seed), options)).toEqual(expected);
  });

  it('counts a repeated message once, words and emojis included', () => {
    const twice: Message[] = messages.flatMap((message) => [message, { ...message }]);
    expect(computeRecap(twice, options)).toEqual(expected);
    expect(computeRecap(shuffled(twice, 9), options)).toEqual(expected);
  });

  it('reports what happened to each message', () => {
    const recap = createRecap(options);
    const results = messages.map((message) => recap.add(message));
    expect(results[0]).toBe('before-period');
    expect(results.slice(1, -1).every((result) => result === 'counted')).toBe(true);
    expect(results.at(-1)).toBe('after-period');
    expect(messages.slice(1, -1).map((message) => recap.add(message))).toEqual(
      new Array(messages.length - 2).fill('duplicate'),
    );
    expect(recap.finish()).toEqual(expected);
  });

  it('shows every card but voice', () => {
    expect(availableCards(computeRecap(messages, options))).toEqual(expectedCards);
  });
});
