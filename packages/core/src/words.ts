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
// These scripts are written without spaces, so what TOKEN takes for one word can be a whole
// sentence, and a sentence must never get into the figures.
const UNSPACED =
  /[\p{Script_Extensions=Han}\p{Script_Extensions=Hiragana}\p{Script_Extensions=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Javanese}]/u;
/** Longer than any word of the languages served, stretched letters aside: it was pasted. */
const MAX_LETTERS = 32;
const LETTER = /\p{L}/gu;
const MIN_LETTERS = 3;
// Three of a letter in a row is feeling, not spelling. No word of these languages has it.
const STRETCHED = /(\p{L})\1{2}/u;
const RUN = /(\p{L})\1+/gu;
// "haha", "ахахах", "xaxa": two h sounds, an a, and nothing but what laughter is typed with.
const LAUGH = /^(?=(?:.*[hхx]){2})(?=.*[aа])[hхxaап]{3,}$/u;
const LINK = /\S*:\/\/\S*/gu;
const CAPITALS = /\p{Lu}/gu;
const SMALL = /\p{Ll}/u;

function fold(token: string): string {
  return token.replace(/'s$/u, '').replaceAll('ё', 'е');
}

function normalize(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(APOSTROPHES, "'");
}

const STOP_WORDS = new Set(
  [...ENGLISH, ...RUSSIAN, ...KAZAKH, ...KAZAKH_PLAIN].map((word) => fold(normalize(word))),
);

// The address patterns take time with the square of an unbroken run, and no word is this
// long: longer runs are dropped before they see one.
const LONGEST_RUN = 128;
const cut = (text: string): string =>
  text.replace(/\S+/gu, (run) => (run.length > LONGEST_RUN ? ' ' : run));

function stripAddresses(text: string): string {
  // The includes() guards skip patterns that would otherwise backtrack over every long word.
  let rest = /[.@]|:\/\//u.test(text) ? cut(text) : text;
  if (rest.includes('://')) rest = rest.replace(SCHEME_URL, ' ');
  // E-mails go before domains, which would otherwise eat the host and leave the name behind.
  if (rest.includes('@')) rest = rest.replace(EMAIL, ' ');
  if (rest.includes('.')) rest = rest.replace(WWW_URL, ' ').replace(BARE_DOMAIN, ' ');
  if (rest.includes('@')) rest = rest.replace(MENTION, ' ');
  return rest;
}

const isWord = (token: string): boolean =>
  !DIGIT.test(token) && !UNSPACED.test(token) && collapse(token, 1).length <= MAX_LETTERS;

/** Every word in the text, folded to one spelling per word, in order. Numbers are left out. */
export function tokens(text: string): string[] {
  const words: string[] = [];
  for (const [token] of stripAddresses(normalize(text)).matchAll(TOKEN)) {
    if (isWord(token)) words.push(fold(token));
  }
  return words;
}

/** Long enough and telling enough to be listed. */
export function countable(word: string): boolean {
  return (word.match(LETTER)?.length ?? 0) >= MIN_LETTERS && !STOP_WORDS.has(word);
}

export const isStretched = (word: string): boolean => STRETCHED.test(word);
export const isLaugh = (word: string): boolean => LAUGH.test(word);

/** Every run of three or more of a letter cut to `keep` of it. */
export function collapse(word: string, keep: 1 | 2): string {
  return word.replace(RUN, (run, letter: string) => (run.length > 2 ? letter.repeat(keep) : run));
}

/** The longest run of one letter, for telling which spelling is drawn out furthest. */
export function longestRun(word: string): number {
  return Math.max(1, ...Array.from(word.matchAll(RUN), ([run]) => run.length));
}

/** The words in the text that are eligible to be the top word, in order. */
export function countableWords(text: string): string[] {
  return tokens(text).filter(countable);
}

const withoutLinks = (text: string): string =>
  text.includes('://') ? cut(text).replace(LINK, ' ') : text;

export function isShout(text: string): boolean {
  const said = withoutLinks(text);
  return !SMALL.test(said) && (said.match(CAPITALS)?.length ?? 0) >= MIN_LETTERS;
}

export const isQuestion = (text: string): boolean => /[?？]/u.test(withoutLinks(text));
