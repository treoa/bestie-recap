import { describe, expect, it } from 'vitest';
import { fullNumber, guessCountry, listCountries } from '../src/screens/mine/phone.ts';

describe('the phone number', () => {
  it.each([
    ['701 234 5678', 'KZ', '+77012345678'],
    // People type the national trunk prefix, which isn't part of the number.
    ['8 (701) 234-56-78', 'KZ', '+77012345678'],
    ['07400 123456', 'GB', '+447400123456'],
    ['+44 7400 123456', 'KZ', '+447400123456'],
    // The library doesn't know this number, so pass it to Telegram to judge.
    ['+888 0123 4567', 'KZ', '+88801234567'],
  ] as const)('%s in %s becomes %s', (typed, country, number) => {
    expect(fullNumber(typed, country)).toBe(number);
  });

  it('is not offered while too short', () => {
    expect(fullNumber('701', 'KZ')).toBeNull();
    expect(fullNumber('', 'KZ')).toBeNull();
  });

  it('starts from the country the browser names, or Kazakhstan', () => {
    expect(guessCountry(['en-GB', 'ru'], 'Europe/London')).toBe('GB');
    expect(guessCountry(['ru', 'kk-KZ'], 'Europe/Moscow')).toBe('KZ');
    expect(guessCountry(['en'], 'Europe/London')).toBe('KZ');
    expect(guessCountry(['en-US'], 'Asia/Almaty')).toBe('KZ');
  });

  it('is picked from a list with names and dialling codes', () => {
    const countries = listCountries('en-GB');
    expect(countries.length).toBeGreaterThan(200);
    expect(countries.find((country) => country.code === 'KZ')).toEqual({
      code: 'KZ',
      name: 'Kazakhstan',
      dial: '7',
    });
  });
});
