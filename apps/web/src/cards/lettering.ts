// Giant lettering bent along wavy lines. Only for fixed words and the year: bent type is
// slow to read, so it never carries a name or the only copy of a number.

import { FACES } from './glyphs.ts';
import { round, escapeXml } from './svg.ts';

type Point = [number, number];

/** Outline commands as contours of closely spaced points, so that bending stays smooth. */
function contours(d: string, offset: number): Point[][] {
  const out: Point[][] = [];
  let current: Point[] = [];
  let pen: Point = [0, 0];
  const steps = 8;
  for (const [, command, body] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = (body ?? '').trim().split(/\s+/).map(Number);
    const at = (i: number): Point => [(n[i] ?? 0) + offset, n[i + 1] ?? 0];
    if (command === 'M') {
      pen = at(0);
      current = [pen];
      out.push(current);
      continue;
    }
    const start = current[0] ?? pen;
    const controls: Point[] =
      command === 'L'
        ? [pen, at(0)]
        : command === 'Q'
          ? [pen, at(0), at(2)]
          : command === 'C'
            ? [pen, at(0), at(2), at(4)]
            : [pen, start];
    for (let step = 1; step <= steps; step++) current.push(bezier(controls, step / steps));
    pen = controls.at(-1) ?? pen;
  }
  return out;
}

function bezier(points: Point[], t: number): Point {
  let level = points;
  while (level.length > 1) {
    level = level.slice(1).map((point, i) => {
      const from = level[i] ?? point;
      return [from[0] + (point[0] - from[0]) * t, from[1] + (point[1] - from[1]) * t];
    });
  }
  return level[0] ?? [0, 0];
}

/** The line, as a height for each position 0..1 across the box. */
export type Edge = (u: number) => number;

/** Stretches a word to fill the area between two lines across [left, left + width]. */
export function bentWord(
  word: string,
  left: number,
  width: number,
  top: Edge,
  bottom: Edge,
  fill: string,
): string {
  const face = FACES[900];
  const cap = 700;
  let cursor = 0;
  const shapes: Point[][] = [];
  for (const char of word) {
    const [advance, d] = face[char] ?? [0, ''];
    shapes.push(...contours(d, cursor));
    cursor += advance;
  }
  // Fit the ink, not the advance box, so both sides sit flush.
  const xs = shapes.flat().map(([x]) => x);
  const from = Math.min(...xs);
  const span = Math.max(...xs) - from || 1;

  const d = shapes
    .map((points) => {
      const mapped = points.map(([x, y]) => {
        const u = (x - from) / span;
        const v = (y + cap) / cap;
        const upper = top(u);
        return `${round(left + u * width)} ${round(upper + v * (bottom(u) - upper))}`;
      });
      return `M${mapped.join('L')}Z`;
    })
    .join('');
  return `<g data-text="${escapeXml(word)}" data-decor="1"><path d="${d}" fill="${fill}"/></g>`;
}
