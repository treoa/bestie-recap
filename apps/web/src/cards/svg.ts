// Small helpers for writing SVG by hand. Every string that reaches the markup goes
// through text(), so escaping happens in exactly one place.
//
// Only presentation attributes are used (no <style>, style="", filters or
// foreignObject): the page's Content-Security-Policy can reject the former inside an
// image, and the latter taints the export canvas in some browsers.

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const MARGIN = 84;
export const CONTENT_WIDTH = WIDTH - MARGIN * 2;

/**
 * One forbidden code point makes the whole image unreadable, and a bidi override in a
 * name would reorder the sentence around it.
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

/** Advance width in em, rounded up: the renderers cannot measure real glyphs. */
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

export function estimateWidth(value: string, size: number, weight = 400, spacing = 0): number {
  const parts = graphemes(value);
  const em = parts.reduce((sum, part) => sum + advance(part), 0);
  // 6% spare for fonts that run wider than the estimate, mostly on Android.
  return em * size * (weight >= 700 ? 1.06 : 1) + parts.length * spacing;
}

/** Shrinks first, and cuts with an ellipsis only once the text is at its smallest size. */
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

  const scaled = Math.floor((size * maxWidth) / width);
  if (scaled >= minSize) return { value: clean, size: scaled };

  const parts = graphemes(clean);
  while (parts.length > 1) {
    parts.pop();
    const cut = `${parts.join('').trimEnd()}…`;
    if (estimateWidth(cut, minSize, weight, spacing) <= maxWidth) {
      return { value: cut, size: minSize };
    }
  }
  return { value: '…', size: minSize };
}

const FAMILY = {
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Noto Sans', Helvetica, Arial, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
  serif: "Georgia, 'Times New Roman', 'Noto Serif', serif",
  emoji: "'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif",
};

export interface TextStyle {
  size: number;
  fill: string;
  weight?: number;
  anchor?: 'start' | 'middle' | 'end';
  family?: keyof typeof FAMILY;
  italic?: boolean;
  spacing?: number;
  /** Without it the text is drawn at `size` whatever its length. */
  maxWidth?: number;
  /** Smallest size before cutting. Below 40 units text is unreadable on a small phone. */
  minSize?: number;
}

export function text(x: number, y: number, value: string, style: TextStyle): string {
  const { fill, weight = 400, anchor = 'start', family = 'sans', italic, spacing = 0 } = style;
  const fitted =
    style.maxWidth === undefined
      ? { value: cleanText(value), size: style.size }
      : fitText(value, style.maxWidth, style.size, style.minSize ?? 40, weight, spacing);
  const attributes = [
    `x="${x}"`,
    `y="${y}"`,
    `font-family="${FAMILY[family]}"`,
    `font-size="${fitted.size}"`,
    `font-weight="${weight}"`,
    `fill="${fill}"`,
    `text-anchor="${anchor}"`,
    italic ? 'font-style="italic"' : '',
    spacing ? `letter-spacing="${spacing}"` : '',
  ];
  return `<text ${attributes.filter(Boolean).join(' ')}>${escapeXml(fitted.value)}</text>`;
}

export const round = (value: number) => Math.round(value * 10) / 10;

/** A column with a rounded top that stands square on its baseline. */
export function column(x: number, baseline: number, width: number, height: number, fill: string) {
  if (height <= 0) return '';
  const r = Math.min(12, width / 2, height);
  const top = baseline - height;
  return `<path d="M${round(x)} ${round(baseline)}V${round(top + r)}Q${round(x)} ${round(top)} ${round(x + r)} ${round(top)}H${round(x + width - r)}Q${round(x + width)} ${round(top)} ${round(x + width)} ${round(top + r)}V${round(baseline)}Z" fill="${fill}"/>`;
}

/** mulberry32. Decorations must look the same on screen, in the export and in tests. */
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
