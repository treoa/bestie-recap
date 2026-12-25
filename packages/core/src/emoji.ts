// No regex `v` flag anywhere: an engine that lacks it rejects the whole bundle at parse time.

// Segmenting costs far more than one test, and most messages have no emoji.
const MAY_CONTAIN_EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{20E3}]/u;
const KEYCAP = /^[0-9#*]\u{FE0F}?\u{20E3}/u;
const FLAG = /^\p{Regional_Indicator}{2}/u;
// Extended_Pictographic alone also matches symbols that are not emoji, such as U+2605.
const PICTOGRAPH = /^(?=\p{Emoji})\p{Extended_Pictographic}/u;

const EMOJI = /\p{Emoji}/u;
const EMOJI_PRESENTATION = /\p{Emoji_Presentation}/u;
const SKIN_TONE = /\p{Emoji_Modifier}/u;

const EMOJI_SELECTOR = '\u{FE0F}';
const TEXT_SELECTOR = '\u{FE0E}';

// Below this sit the copyright, registered and trademark signs, double punctuation and
// arrows. People type those as text, so they count only when sent in emoji style.
const FIRST_SYMBOL_BLOCK = 0x2300;

// Created on first use so that an engine without Segmenter fails on counting, not on import.
let segmenter: Intl.Segmenter | undefined;

function isEmoji(grapheme: string): boolean {
  if (KEYCAP.test(grapheme) || FLAG.test(grapheme)) return true;
  if (!PICTOGRAPH.test(grapheme) || grapheme.includes(TEXT_SELECTOR)) return false;
  return (grapheme.codePointAt(0) ?? 0) >= FIRST_SYMBOL_BLOCK || grapheme[1] === EMOJI_SELECTOR;
}

/**
 * One key per emoji in the text, in order. A key has no U+FE0F, so that both spellings
 * of an emoji are counted together.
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
 * The fully qualified spelling of a key. Derived from the key alone, never from a
 * spelling seen in the chat, so the result cannot depend on message order.
 */
export function displayEmoji(key: string): string {
  const points = Array.from(key);
  return points
    .map((point, index) => {
      const textStyle = EMOJI.test(point) && !EMOJI_PRESENTATION.test(point);
      // A skin tone already forces emoji style, and a selector between them would split them.
      const toned = SKIN_TONE.test(points[index + 1] ?? '');
      return textStyle && !toned ? point + EMOJI_SELECTOR : point;
    })
    .join('');
}
