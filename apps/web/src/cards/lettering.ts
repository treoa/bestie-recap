// Giant lettering bent out of shape. Only for fixed words, the year and a top word the
// user has chosen to show: bent type is slow to read, so it never carries a name or the
// only copy of anything.

import { CAP_HEIGHT, FACES } from './glyphs.ts';
import { round, escapeXml } from './svg.ts';

type Point = [number, number];

/** How many straight pieces stand in for one outline command of this length. */
type Steps = (length: number) => number;

/** Outline commands as contours of closely spaced points, so that bending stays smooth. */
function contours(d: string, offset: number, steps: Steps): Point[][] {
  const out: Point[][] = [];
  let current: Point[] = [];
  let pen: Point = [0, 0];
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
    const end = controls.at(-1) ?? pen;
    const count = steps(Math.hypot(end[0] - pen[0], end[1] - pen[1]));
    for (let step = 1; step <= count; step++) current.push(bezier(controls, step / count));
    pen = end;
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

/** The outlines of a word set in one line, and the box its ink takes. */
function outlines(word: string, steps: Steps, space = 1) {
  const face = FACES[1000];
  let cursor = 0;
  const shapes: Point[][] = [];
  for (const char of word) {
    const [advance, d] = face[char] ?? [0, ''];
    shapes.push(...contours(d, cursor, steps));
    cursor += char === ' ' ? advance * space : advance;
  }
  // Fit the ink, not the advance box, so both sides sit flush.
  const all = shapes.flat();
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  return {
    shapes,
    left,
    top,
    width: Math.max(...xs) - left || 1,
    height: Math.max(...ys) - top || 1,
  };
}

const path = (points: Point[]) => `M${points.map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`;

const drawn = (word: string, d: string, fill: string) =>
  `<g data-text="${escapeXml(word)}" data-decor="1"><path d="${d}" fill="${fill}"/></g>`;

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
  const word900 = outlines(word, () => 8);
  const d = word900.shapes
    .map((points) =>
      path(
        points.map(([x, y]) => {
          const u = (x - word900.left) / word900.width;
          const v = (y + CAP_HEIGHT) / CAP_HEIGHT;
          const upper = top(u);
          return [left + u * width, upper + v * (bottom(u) - upper)];
        }),
      ),
    )
    .join('');
  return drawn(word, d, fill);
}

/** 0 at the ends of [from, to], 1 once `over` inside. */
const eased = (value: number, from: number, to: number, over: number) =>
  Math.max(0, Math.min(1, Math.min(value - from, to - value) / over));

export interface Liquid {
  left: number;
  width: number;
  top: number;
  rowHeight: number;
  gap: number;
  rows: number;
}

/** A word repeated in rows across the box and pushed through one flowing field. */
export function liquid(word: string, box: Liquid, fill: string): string {
  const { left, width, top, rowHeight, gap, rows } = box;
  const right = left + width;
  const bottom = top + rows * rowHeight + (rows - 1) * gap;
  const set = outlines(word, (length) => Math.max(6, Math.ceil(length / 14)), 1.9);
  let d = '';
  for (let row = 0; row < rows; row++) {
    const rowTop = top + row * (rowHeight + gap);
    for (const run of set.shapes) {
      d += path(
        run.map(([x, y]) => {
          const px = left + ((x - set.left) / set.width) * width;
          const py = rowTop + ((y - set.top) / set.height) * rowHeight;
          const dx =
            22 *
            Math.sin(py * 0.021 + px * 0.004 + 0.6) *
            Math.sin(px * 0.0062 + 2.1) *
            eased(px, left, right, 170);
          const dy =
            (24 * Math.sin(px * 0.0094 + 1.9 * Math.sin(py * 0.0085)) +
              10 * Math.sin(px * 0.023 + py * 0.017)) *
            Math.sin(px * 0.0041 + 0.9) *
            eased(py, top - 30, bottom + 30, 70) *
            eased(px, left, right, 190);
          return [px + dx, py + dy];
        }),
      );
    }
  }
  return drawn(word, d, fill);
}
