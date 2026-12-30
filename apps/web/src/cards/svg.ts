// Small helpers for writing SVG by hand. All text in the markup goes through text() or
// lettering.ts, so escaping is in one place.
//
// Letters are drawn from TikTok Sans outlines, so cards look the same everywhere and text width is
// known exactly. Each drawn string is also stored in data-text, which the tests use to check that
// hidden names and words aren't in the image.
//
// Only presentation attributes are used (no <style>, style="", filters or foreignObject): the
// Content-Security-Policy can block inline styles in images, and filters and foreignObject taint
// the export canvas in some browsers.

import { FACES, KANJI, type Face } from './glyphs.ts';

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const MARGIN = 120;
export const CONTENT_WIDTH = WIDTH - MARGIN * 2;

/**
 * Removes characters that would break the image, and bidi overrides that would reorder the text
 * around a name.
 */
function allowed(code: number): boolean {
  if (code === 9 || code === 10 || code === 13) return true;
  if (code < 32 || (code >= 0x7f && code <= 0x9f)) return false;
  if (code >= 0xd800 && code <= 0xdfff) return false;
  if ((code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069)) return false;
  return code !== 0xfffe && code !== 0xffff;
}

export function cleanText(value: string): string {
  return Array.from(value)
    .filter((char) => allowed(char.codePointAt(0) ?? 0))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

export function escapeXml(value: string): string {
  return cleanText(value).replace(/[&<>"']/g, (char) => ENTITIES[char] ?? char);
}

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const graphemes = (value: string) => Array.from(segmenter.segment(value), (part) => part.segment);

/** Estimated advance width in em, rounded up, since we can't measure real glyphs. */
function advance(grapheme: string): number {
  if (/[\p{Extended_Pictographic}\p{Regional_Indicator}\u{20E3}]/u.test(grapheme)) return 1.3;
  if (/^ /.test(grapheme)) return 0.28;
  if (/^[ijlI.,:;'|!]/.test(grapheme)) return 0.33;
  if (/^[ftr()[\]{}/\\"-]/.test(grapheme)) return 0.46;
  if (/^[mw]/.test(grapheme)) return 0.92;
  if (/^[MW@%]/.test(grapheme)) return 1.02;
  if (/^[0-9]/.test(grapheme)) return 0.65;
  if (/^[жшщюыфм]/.test(grapheme)) return 0.92;
  if (/^[ЖШЩЮЫФМ]/.test(grapheme)) return 1.08;
  if (/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}]/u.test(grapheme)) {
    return /^\p{Lu}/u.test(grapheme) ? 0.76 : 0.62;
  }
  if (/^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(grapheme)) {
    return 1.08;
  }
  return 0.8;
}

/** The wide headline font, selected like a weight. */
export const WIDE = 1000;

export const faceFor = (weight: number): Face =>
  FACES[weight >= WIDE ? WIDE : weight >= 800 ? 900 : weight >= 600 ? 700 : 400];

/** Whether every character can be drawn from outlines. Emoji and most scripts can't. */
export function covered(value: string, face: Face): boolean {
  return Array.from(value).every((char) => Object.hasOwn(face, char));
}

export function estimateWidth(value: string, size: number, weight = 700, spacing = 0): number {
  const face = faceFor(weight);
  const chars = Array.from(value);
  if (covered(value, face)) {
    const units = chars.reduce((sum, char) => sum + (face[char]?.[0] ?? 0), 0);
    return (units * size) / 1000 + chars.length * spacing;
  }
  const parts = graphemes(value);
  const em = parts.reduce((sum, part) => sum + advance(part), 0);
  // 6% extra for fallback fonts that are wider than the estimate, mostly on Android.
  return em * size * (weight >= 700 ? 1.06 : 1) + parts.length * spacing;
}

/** Shrinks the text first, and only truncates with an ellipsis at the minimum size. */
export function fitText(
  value: string,
  maxWidth: number,
  size: number,
  minSize: number,
  weight = 400,
  spacing = 0,
): { value: string; size: number } {
  const clean = cleanText(value);
  const width = estimateWidth(clean, size, weight, spacing);
  if (width <= maxWidth) return { value: clean, size };

  // Letter spacing doesn't scale with font size.
  const gaps = Array.from(clean).length * spacing;
  const scaled = Math.floor((size * (maxWidth - gaps)) / (width - gaps));
  if (scaled >= minSize) return { value: clean, size: scaled };

  const parts = graphemes(clean);
  const cut = (length: number) => `${parts.slice(0, length).join('').trimEnd()}…`;
  // Binary search for the longest prefix that fits. Trimming one character at a time takes seconds
  // for very long names.
  let fits = 0;
  let over = parts.length;
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2);
    if (estimateWidth(cut(middle), minSize, weight, spacing) <= maxWidth) fits = middle;
    else over = middle;
  }
  return { value: fits > 0 ? cut(fits) : '…', size: minSize };
}

const FAMILY = {
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', Helvetica, Arial, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
  emoji: "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
};

export interface TextStyle {
  size: number;
  fill: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
  family?: keyof typeof FAMILY;
  /** Extra space after each character, in card units. */
  spacing?: number;
  /** Horizontal scale for the wide display font. */
  stretch?: number;
  /** Slant in degrees, for tags. */
  slant?: number;
  /** Highlights one character, by index, in another colour. */
  highlight?: { at: number; fill: string };
  /** Without this the text is always drawn at `size`. */
  maxWidth?: number;
  /** Smallest size before truncating. Below 40 units it's unreadable on a small phone. */
  minSize?: number;
  /**
   * Decoration that repeats something written larger elsewhere. It may be small or off the card,
   * so never use it for names or words from the chat.
   */
  decor?: boolean;
}

const fixed = (value: number) => Math.round(value * 10000) / 10000;

export function text(x: number, y: number, value: string, style: TextStyle): string {
  const { fill, weight = 700, anchor = 'start', family = 'sans' } = style;
  const { spacing = 0, stretch = 1, slant = 0, highlight } = style;
  const clean = cleanText(value).normalize('NFC');
  const fitted =
    style.maxWidth === undefined
      ? { value: clean, size: style.size }
      : fitText(clean, style.maxWidth / stretch, style.size, style.minSize ?? 40, weight, spacing);
  const escaped = escapeXml(fitted.value);
  const decor = style.decor ? ' data-decor="1"' : '';
  const face = faceFor(weight);
  const width = estimateWidth(fitted.value, fitted.size, weight, spacing) * stretch;
  const left = anchor === 'start' ? x : anchor === 'middle' ? x - width / 2 : x - width;

  if (family === 'emoji' || !covered(fitted.value, face)) {
    const attributes = [
      `x="${x}"`,
      `y="${y}"`,
      `font-family="${FAMILY[family]}"`,
      `font-size="${fitted.size}"`,
      `font-weight="${Math.min(weight, 900)}"`,
      `fill="${fill}"`,
      `text-anchor="${anchor}"`,
      spacing ? `letter-spacing="${spacing}"` : '',
    ];
    return `<text ${attributes.filter(Boolean).join(' ')}${decor}>${escaped}</text>`;
  }

  const scale = fitted.size / 1000;
  let cursor = 0;
  let paths = '';
  for (const [i, char] of Array.from(fitted.value).entries()) {
    const [advanceWidth, d] = face[char] ?? [0, ''];
    const colour = highlight?.at === i ? ` fill="${highlight.fill}"` : '';
    if (d) paths += `<path transform="translate(${Math.round(cursor)})" d="${d}"${colour}/>`;
    cursor += advanceWidth + spacing / scale;
  }
  const transform = [
    `translate(${fixed(left)} ${fixed(y)})`,
    slant ? `skewX(${-slant})` : '',
    `scale(${fixed(scale * stretch)} ${fixed(scale)})`,
  ];
  return (
    `<g data-text="${escaped}" data-size="${fitted.size}" data-width="${Math.round(width)}" ` +
    `fill="${fill}" transform="${transform.filter(Boolean).join(' ')}"${decor}>${paths}</g>`
  );
}

export const round = (value: number) => Math.round(value * 10) / 10;

/** A bar with a rounded top and a flat bottom. */
export function column(x: number, baseline: number, width: number, height: number, fill: string) {
  if (height <= 0) return '';
  const r = Math.min(12, width / 2, height);
  const top = baseline - height;
  return `<path d="M${round(x)} ${round(baseline)}V${round(top + r)}Q${round(x)} ${round(top)} ${round(x + r)} ${round(top)}H${round(x + width - r)}Q${round(x + width)} ${round(top)} ${round(x + width)} ${round(top + r)}V${round(baseline)}Z" fill="${fill}"/>`;
}

/** mulberry32, so decorations look the same on screen, in the export and in tests. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface KanjiStyle {
  size: number;
  /** Outline only, unless a fill is given. */
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  /** Stack the characters vertically, as Japanese text can be. */
  vertical?: boolean;
}

/**
 * Draws Japanese from its own outlines, centred on `x`, with `y` as the first character's
 * baseline. Decoration only, repeating what the page says in words, and limited to the characters
 * in KANJI.
 */
export function japanese(x: number, y: number, value: string, style: KanjiStyle): string {
  const { size, fill = 'none', stroke, strokeWidth = 3, opacity, vertical = false } = style;
  const scale = size / 1000;
  const paint = stroke
    ? ` stroke="${stroke}" stroke-width="${round(strokeWidth / scale)}" stroke-linejoin="round"`
    : '';
  const seen = opacity === undefined ? '' : ` opacity="${opacity}"`;
  const chars = Array.from(value);
  const glyphs = chars.map((char, i) => {
    const [advanceWidth, d] = KANJI[char] ?? [1000, ''];
    const left = vertical ? x - size / 2 : x - (chars.length * size) / 2 + i * size;
    const top = vertical ? y + i * size * 1.12 : y;
    const centred = (size - advanceWidth * scale) / 2;
    return `<path transform="translate(${round(left + centred)} ${round(top)}) scale(${scale})" d="${d}"/>`;
  });
  return `<g data-text="${escapeXml(value)}" data-decor="1" fill="${fill}"${paint}${seen}>${glyphs.join('')}</g>`;
}
