// Don't use the regex `v` flag: older engines fail to parse the whole bundle.

// Segmenting is slow and most messages have no emoji, so check with a regex first.
const MAY_CONTAIN_EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{20E3}]/u;
const KEYCAP = /^[0-9#*]\u{FE0F}?\u{20E3}/u;
const FLAG = /^\p{Regional_Indicator}{2}/u;
// Extended_Pictographic also matches some non-emoji symbols, such as U+2605.
const PICTOGRAPH = /^(?=\p{Emoji})\p{Extended_Pictographic}/u;

const EMOJI = /\p{Emoji}/u;
const EMOJI_PRESENTATION = /\p{Emoji_Presentation}/u;
const SKIN_TONE = /\p{Emoji_Modifier}/u;

const EMOJI_SELECTOR = '\u{FE0F}';
const TEXT_SELECTOR = '\u{FE0E}';

// Symbols below this code point (copyright, trademark, double punctuation, arrows) are usually
// typed as text, so we only count them when sent in emoji style.
const FIRST_SYMBOL_BLOCK = 0x2300;

// Created lazily, so a browser without Intl.Segmenter only fails when counting, not on load.
let segmenter: Intl.Segmenter | undefined;

function isEmoji(grapheme: string): boolean {
  if (KEYCAP.test(grapheme) || FLAG.test(grapheme)) return true;
  if (!PICTOGRAPH.test(grapheme) || grapheme.includes(TEXT_SELECTOR)) return false;
  return (grapheme.codePointAt(0) ?? 0) >= FIRST_SYMBOL_BLOCK || grapheme[1] === EMOJI_SELECTOR;
}

/**
 * Returns one key per emoji, in order. Keys drop U+FE0F so both spellings count as the same emoji.
 */
export function emojiKeys(text: string): string[] {
  if (!MAY_CONTAIN_EMOJI.test(text)) return [];
  segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const keys: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    if (isEmoji(segment)) keys.push(segment.replaceAll(EMOJI_SELECTOR, ''));
  }
  return keys;
}

/**
 * Returns the fully qualified form of a key. It's built from the key alone, so message order can't
 * change the result.
 */
export function displayEmoji(key: string): string {
  const points = Array.from(key);
  return points
    .map((point, index) => {
      const textStyle = EMOJI.test(point) && !EMOJI_PRESENTATION.test(point);
      // A skin tone already implies emoji style, and adding U+FE0F would split the sequence.
      const toned = SKIN_TONE.test(points[index + 1] ?? '');
      return textStyle && !toned ? point + EMOJI_SELECTOR : point;
    })
    .join('');
}
