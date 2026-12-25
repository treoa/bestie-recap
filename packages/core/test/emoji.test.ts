import { describe, expect, it } from 'vitest';

import { computeRecap } from '../src/index.ts';
import { displayEmoji, emojiKeys } from '../src/emoji.ts';
import { at } from './helpers.ts';

const found = (text: string): string[] => emojiKeys(text).map(displayEmoji);

describe('emojis', () => {
  it.each([
    '0123456789 # *',
    '© ® ™ ‼ ⁉ ↔ ℹ',
    '★ → • № °',
    '\u{2764}\u{FE0E}',
    '\u{1F3FD}',
    '\u{1F1F0}',
    'жай мәтін, plain text',
  ])('finds none in %j', (text) => {
    expect(found(text)).toEqual([]);
  });

  it.each([
    ['keycaps', '1️⃣#️⃣*️⃣', ['1️⃣', '#️⃣', '*️⃣']],
    ['an unqualified keycap', '1\u{20E3}', ['1️⃣']],
    ['flags', '🇰🇿🇺🇸', ['🇰🇿', '🇺🇸']],
    ['a subdivision flag', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', ['🏴󠁧󠁢󠁳󠁣󠁴󠁿']],
    ['ZWJ sequences', '👨‍👩‍👧‍👦🏳️‍🌈❤️‍🔥🏃‍♀️', ['👨‍👩‍👧‍👦', '🏳️‍🌈', '❤️‍🔥', '🏃‍♀️']],
    ['skin tones', '👍👍🏿✌🏽', ['👍', '👍🏿', '✌🏽']],
    ['signs sent in emoji style', '©️®️™️‼️', ['©️', '®️', '™️', '‼️']],
    ['symbols typed without U+FE0F', '\u{2764}\u{263A}', ['❤️', '☺️']],
    ['a selector an emoji does not need', '\u{2615}\u{FE0F}', ['☕']],
    ['emojis inside text', 'ok🎉then#1', ['🎉']],
  ])('finds %s', (_name, text, emojis) => {
    expect(found(text)).toEqual(emojis);
  });

  it('counts both spellings as one emoji, whichever comes first', () => {
    const options = { period: { from: '2026-01-01', to: '2027-01-01' }, timeZone: 'UTC' };
    const messages = [
      at(1, '2026-02-02T03:00:00Z', 'me', { text: '\u{2764}' }),
      at(2, '2026-02-02T03:01:00Z', 'me', { text: '\u{2764}\u{FE0F}' }),
    ];
    for (const order of [messages, messages.toReversed()]) {
      expect(computeRecap(order, options).topEmojis.overall).toEqual([
        { emoji: '\u{2764}\u{FE0F}', count: 2 },
      ]);
    }
  });
});
