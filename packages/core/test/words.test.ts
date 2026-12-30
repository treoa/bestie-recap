import { describe, expect, it } from 'vitest';

import { countableWords } from '../src/words.ts';

describe('words', () => {
  it.each([
    ['case in any alphabet', 'Кофе КОФЕ Coffee', ['кофе', 'кофе', 'coffee']],
    ['three letters or more', 'a ab abc әже', ['abc', 'әже']],
    ['no digits', 'abc123 2026 covid19 5pm', []],
    ['ё folded to е', 'ёлка Ёлка', ['елка', 'елка']],
    ['decomposed input', 'е\u{308}лка сараи\u{306}', ['елка', 'сарай']],
    ['apostrophes', 'don’t can\u{2019}t Dana’s', ['dana']],
    ['hyphens split', 'ice-cream', ['ice', 'cream']],
    ['a selector left by an emoji', '\u{2764}\u{FE0F}kitten', ['kitten']],
  ])('handles %s', (_name, text, words) => {
    expect(countableWords(text)).toEqual(words);
  });

  it.each([
    'https://example.com/kitten?q=puppy',
    'HTTP://EXAMPLE.COM/Kitten',
    'www.kitten-shop.org,',
    'kitten.example.kz',
    'bit.ly/kitten',
    't.me/kitten',
    'john.doe+kitten@example.com',
    'kitten@www.example.com',
    '@kitten_lover',
    '(@kitten)',
  ])('drops the address %s', (address) => {
    expect(countableWords(`puppy ${address} puppy`)).toEqual(['puppy', 'puppy']);
  });

  it('keeps both words when a space is missing after a full stop', () => {
    expect(countableWords('great.coffee кот.кофе')).toEqual(['great', 'coffee', 'кот', 'кофе']);
  });

  it.each([
    ['English', 'the and with they because don\'t dont let\'s really coffee', 'coffee'],
    ['Russian', 'это что всё ещё меня тебе сейчас вообще кофе', 'кофе'],
    ['Kazakh', 'және үшін бірақ қазір өте жоқ сияқты шай', 'шай'],
    ['Kazakh typed without its own letters', 'жане ушин бирак казир оте жок сиякты шай', 'шай'],
  ])('drops %s stop words', (_language, text, kept) => {
    expect(countableWords(text)).toEqual([kept]);
  });

  it('does not strip Kazakh letters from the words it keeps', () => {
    expect(countableWords('қалайсың')).toEqual(['қалайсың']);
  });

  it('keeps mother and the name Ali, which look like stop words', () => {
    expect(countableWords('ана Али әлі')).toEqual(['ана', 'али']);
  });
});

describe('an unbroken run of thousands', () => {
  // Each of these reaches an address pattern, which would take a second or more on the run.
  const run = 'a'.repeat(8000);
  const crafted = `${run} ${run}://x ${run}@b.cd ${run}. salem`;

  it('is dropped before it can stall the count', () => {
    const start = performance.now();
    for (let i = 0; i < 20; i++) expect(countableWords(crafted)).toEqual(['salem']);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
