import { describe, expect, it } from 'vitest';

import { availableCards, computeRecap } from '../src/index.ts';
import { createSampleChat } from '../src/sample/index.ts';
import { referenceRecap } from './reference.ts';
import { shuffled } from './helpers.ts';

const chat = createSampleChat();
const options = { period: chat.period, timeZone: chat.timeZone };

describe('the sample chat', () => {
  const expected = referenceRecap(chat.messages, chat.period.from, chat.period.to);

  it('matches the naive implementation', () => {
    expect(computeRecap(chat.messages, options)).toEqual(expected);
  });

  it('matches it newest first and shuffled', () => {
    expect(computeRecap(chat.messages.toReversed(), options)).toEqual(expected);
    expect(computeRecap(shuffled(chat.messages, 42), options)).toEqual(expected);
  });

  it('is rich enough to fill every demo card', () => {
    expect(availableCards(computeRecap(chat.messages, options))).toEqual([
      'firstMessage',
      'totals',
      'days',
      'months',
      'busiestDay',
      'streak',
      'rhythm',
      'latestNight',
      'starters',
      'replyTime',
      'silence',
      'quiz',
      'versus',
      'habits',
      'emojis',
      'topWord',
      'words',
      'stretch',
      'voice',
      'media',
    ]);
  });
});
