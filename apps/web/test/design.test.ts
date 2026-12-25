import { describe, expect, it } from 'vitest';
import { BLACK, ORANGE, PAPER, WHITE, themes } from '../src/cards/theme.ts';
import { plural } from '../src/i18n/dictionary.ts';
import { en } from '../src/i18n/en.ts';
import { formatters } from '../src/i18n/format.ts';

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe('card colours meet WCAG AA', () => {
  it.each(Object.entries(themes))('%s', (_name, theme) => {
    for (const background of theme.bg) {
      expect(contrast(theme.ink, background), 'ink').toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.soft, background), 'soft').toBeGreaterThanOrEqual(4.5);
      // Large text only, which the card tests enforce.
      expect(contrast(theme.accent, background), 'accent').toBeGreaterThanOrEqual(3);
      // Bars and segments are graphics, which need 3:1.
      expect(contrast(theme.me, background), 'me').toBeGreaterThanOrEqual(3);
      expect(contrast(theme.friend, background), 'friend').toBeGreaterThanOrEqual(3);
      expect(contrast(theme.muted, background), 'muted').toBeGreaterThanOrEqual(3);
    }
    // Labels inside bars are set large.
    expect(contrast(theme.onMe, theme.me), 'label on me').toBeGreaterThanOrEqual(3);
    expect(contrast(theme.onFriend, theme.friend), 'label on friend').toBeGreaterThanOrEqual(3);
  });

  it('on the frame around the poster too', () => {
    expect(contrast(BLACK, PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#3d3833', PAPER)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(BLACK, ORANGE), 'page tag').toBeGreaterThanOrEqual(4.5);
    expect(contrast(WHITE, BLACK), 'demo tag').toBeGreaterThanOrEqual(4.5);
  });
});

describe('plurals and formats', () => {
  it('follow the English rules', () => {
    expect(en.card.totals.unit(1)).toBe('message');
    expect(en.card.totals.unit(0)).toBe('messages');
    expect(en.card.totals.unit(21)).toBe('messages');
    expect(en.card.topWord.said(1, '1')).toBe('said once');
  });

  it('can express the categories other languages need', () => {
    const russian = { one: 'сообщение', few: 'сообщения', many: 'сообщений', other: 'сообщения' };
    expect([1, 2, 5, 21, 1.5].map((n) => plural('ru', n, russian))).toEqual([
      'сообщение',
      'сообщения',
      'сообщений',
      'сообщение',
      'сообщения',
    ]);
  });

  it('write durations in the two largest sensible units', () => {
    const { duration } = formatters(en);
    expect([45, 60, 95, 600, 3600, 3700, 90_000].map(duration)).toEqual([
      '45 sec',
      '1 min',
      '1 min 35 sec',
      '10 min',
      '1 h',
      '1 h 2 min',
      '25 h',
    ]);
  });

  it('print a stored date as that date whatever the reader’s time zone', () => {
    expect(formatters(en).dayMonth('2026-01-01')).toBe('1 January');
    expect(formatters(en).weekday('2026-03-14')).toBe('Saturday');
    expect(formatters(en).weekdayName(0)).toBe('Monday');
    expect(formatters(en).weekdayName(6)).toBe('Sunday');
  });
});
