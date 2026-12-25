import { ENGLISH, KAZAKH, KAZAKH_PLAIN, RUSSIAN } from './stopwords.ts';

// \p{L} throughout: \w and \b only understand Latin letters.
const SCHEME_URL = /[a-z][a-z0-9+.-]*:\/\/\S*/gu;
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const WWW_URL = /www\.\S+/gu;
// A bare "word.word" is often just a missing space, so it needs a known ending or a path.
const BARE_DOMAIN =
  /(?:[\p{L}\p{N}-]+\.)+(?:(?:com|net|org|edu|gov|info|io|app|dev|xyz|ru|kz|uz|kg|ua|su|uk|de|рф|қаз)(?![\p{L}\p{N}-])(?:[/?#:]\S*)?|\p{L}{2,}\/\S*)/gu;
const MENTION = /@[\p{L}\p{N}_]+/gu;
// Starts on a letter or digit so that a stray U+FE0F after an emoji cannot join a word.
const TOKEN = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:'[\p{L}\p{N}][\p{L}\p{M}\p{N}]*)*/gu;
const APOSTROPHES = /[\u{2018}\u{2019}\u{02BC}]/gu;
const DIGIT = /\p{N}/u;
const LETTER = /\p{L}/gu;
const MIN_LETTERS = 3;

function fold(token: string): string {
  return token.replace(/'s$/u, '').replaceAll('ё', 'е');
}

function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(APOSTROPHES, "'");
}

const STOP_WORDS = new Set(
  [...ENGLISH, ...RUSSIAN, ...KAZAKH, ...KAZAKH_PLAIN].map((word) => fold(normalize(word))),
);

function stripAddresses(text: string): string {
  // The includes() guards skip patterns that would otherwise backtrack over every long word.
  let rest = text;
  if (rest.includes('://')) rest = rest.replace(SCHEME_URL, ' ');
  // E-mails go before domains, which would otherwise eat the host and leave the name behind.
  if (rest.includes('@')) rest = rest.replace(EMAIL, ' ');
  if (rest.includes('.')) rest = rest.replace(WWW_URL, ' ').replace(BARE_DOMAIN, ' ');
  if (rest.includes('@')) rest = rest.replace(MENTION, ' ');
  return rest;
}

/** The words in the text that are eligible to be the top word, in order. */
export function countableWords(text: string): string[] {
  const words: string[] = [];
  for (const [token] of stripAddresses(normalize(text)).matchAll(TOKEN)) {
    if (DIGIT.test(token)) continue;
    const word = fold(token);
    if ((word.match(LETTER)?.length ?? 0) < MIN_LETTERS || STOP_WORDS.has(word)) continue;
    words.push(word);
  }
  return words;
}
