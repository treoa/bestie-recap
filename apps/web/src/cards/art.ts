// Original artwork drawn from plain shapes. All positions are fixed or seeded.

import { BLACK, ORANGE, PAPER, WHITE, YELLOW } from './theme.ts';
import { random, round } from './svg.ts';

/** A mandarin, the fruit of New Year here, used as the mark in the corner. */
export function mandarin(cx: number, cy: number, r: number, tilt = 0): string {
  const s = r / 100;
  return `<g transform="translate(${round(cx)} ${round(cy)}) rotate(${tilt}) scale(${round(s * 100) / 100})">
<ellipse cx="0" cy="6" rx="102" ry="94" fill="${ORANGE}"/>
<path d="M-62 -20Q-50 -58 -12 -68" stroke="${WHITE}" stroke-width="16" stroke-linecap="round" fill="none"/>
<path d="M2 -84C22 -132 76 -136 110 -106C80 -76 32 -68 2 -84Z" fill="${BLACK}"/>
</g>`;
}

/** A four-point sparkle. */
export function sparkle(cx: number, cy: number, r: number, fill: string): string {
  const k = r * 0.18;
  return `<path d="M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z" fill="${fill}"/>`;
}

/** The "go on" arrow of a magazine page, pointing up and to the right. */
export function arrow(x: number, y: number, size: number, stroke: string): string {
  return `<path d="M${x} ${y + size}L${x + size} ${y}M${x + size * 0.25} ${y}H${x + size}V${y + size * 0.75}" stroke="${stroke}" stroke-width="${round(size * 0.14)}" fill="none"/>`;
}

/** A splash of thin wedges, fanning out from a point. */
export function burst(cx: number, cy: number, r: number, fill: string, turn = 0): string {
  let out = '';
  for (let i = 0; i < 5; i++) {
    const angle = ((turn + i * 26) * Math.PI) / 180;
    const length = r * (i % 2 === 0 ? 1 : 0.68);
    const at = (a: number, d: number) =>
      `${round(cx + Math.cos(a) * d)} ${round(cy + Math.sin(a) * d)}`;
    out += `M${at(angle, r * 0.3)}L${at(angle - 0.09, length)}L${at(angle + 0.09, length)}Z`;
  }
  return `<path d="${out}" fill="${fill}"/>`;
}

/** Pagination dots, filled up to where the story has got to. */
export function dots(x: number, y: number, count: number, filled: number, color: string): string {
  let out = '';
  for (let i = 0; i < count; i++) {
    const cx = x + i * 30;
    out +=
      i < filled
        ? `<circle cx="${cx}" cy="${y}" r="9" fill="${color}"/>`
        : `<circle cx="${cx}" cy="${y}" r="8" fill="none" stroke="${color}" stroke-width="2.5"/>`;
  }
  return out;
}

/** Thin rounded brackets just inside the corners of a box. */
export function corners(x: number, y: number, w: number, h: number, stroke: string): string {
  const k = 56;
  const r = 24;
  const d =
    `M${x} ${y + k}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + k}` +
    `M${x + w - k} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + k}` +
    `M${x + w} ${y + h - k}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + w - k}` +
    `M${x + k} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + h - k}`;
  return `<path d="${d}" stroke="${stroke}" stroke-width="4" fill="none"/>`;
}

/** Puffs of cloud made of overlapping circles. */
export function cloud(cx: number, cy: number, width: number, fill: string, seed: number): string {
  const next = random(seed);
  let out = '';
  for (let i = 0; i < 9; i++) {
    const t = i / 8 - 0.5;
    const r = width * (0.11 + 0.08 * next()) * (1.15 - Math.abs(t));
    out += `<circle cx="${round(cx + t * width)}" cy="${round(cy - r * 0.45 * next())}" r="${round(r)}" fill="${fill}"/>`;
  }
  return `${out}<rect x="${round(cx - width / 2)}" y="${round(cy)}" width="${round(width)}" height="${round(width * 0.09)}" fill="${fill}"/>`;
}

/** A jagged ridge with snow caps, filling from `left` to `right` down to `base`. */
export function mountains(
  left: number,
  right: number,
  base: number,
  height: number,
  seed: number,
  fill: string,
  snowFill?: string,
): string {
  const next = random(seed);
  const peaks = 4;
  const span = (right - left) / peaks;
  let ridge = `M${left} ${base}L${left} ${round(base - height * 0.35)}`;
  let caps = '';
  let valley = { x: left, y: base - height * 0.35 };
  for (let i = 0; i < peaks; i++) {
    const top = { x: left + span * (i + 0.35 + next() * 0.3), y: base - height * (0.6 + next() * 0.4) };
    const after = { x: left + span * (i + 1), y: base - height * (0.2 + next() * 0.25) };
    ridge += `L${round(top.x)} ${round(top.y)}L${round(after.x)} ${round(after.y)}`;
    const mix = (a: { x: number; y: number }, t: number) =>
      `${round(top.x + (a.x - top.x) * t)} ${round(top.y + (a.y - top.y) * t)}`;
    caps +=
      `M${round(top.x)} ${round(top.y)}L${mix(after, 0.3)}L${mix(after, 0.14)}` +
      `L${mix(valley, 0.24)}L${mix(valley, 0.12)}L${mix(valley, 0.32)}Z`;
    valley = after;
  }
  ridge += `L${right} ${base}Z`;
  const snow = snowFill ? `<path d="${caps}" fill="${snowFill}"/>` : '';
  return `<path d="${ridge}" fill="${fill}"/>${snow}`;
}

/** Print dots that grow along one direction, like a screen-printed shadow. */
export function halftone(
  x: number,
  y: number,
  columns: number,
  rows: number,
  step: number,
  fill: string,
): string {
  let d = '';
  for (let row = 0; row < rows; row++) {
    const r = round(step * 0.42 * ((row + 1) / rows));
    if (r < 0.8) continue;
    for (let col = 0; col < columns; col++) {
      const cx = round(x + col * step + (row % 2 === 0 ? 0 : step / 2));
      const cy = round(y + row * step);
      d += `M${round(cx - r)} ${cy}a${r} ${r} 0 1 0 ${round(r * 2)} 0a${r} ${r} 0 1 0 ${round(-r * 2)} 0Z`;
    }
  }
  return `<path d="${d}" fill="${fill}"/>`;
}

export function moon(cx: number, cy: number, r: number, fill: string): string {
  return `<path d="M${cx + r * 0.2} ${cy - r}A${r} ${r} 0 1 0 ${cx + r * 0.95} ${cy + r * 0.45}A${r * 0.82} ${r * 0.82} 0 0 1 ${cx + r * 0.2} ${cy - r}Z" fill="${fill}"/>`;
}

export function stars(seed: number, x: number, y: number, w: number, h: number, fill: string) {
  const next = random(seed);
  let out = '';
  for (let i = 0; i < 28; i++) {
    out += `<circle cx="${round(x + next() * w)}" cy="${round(y + next() * h)}" r="${round(1.5 + next() * 3)}" fill="${fill}"/>`;
  }
  return out;
}

/** A speech bubble holding three dots, its tail on the left or the right. */
export function bubble(
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  ink: string,
  tail: 'left' | 'right',
): string {
  const tx = tail === 'left' ? x + w * 0.2 : x + w * 0.8;
  const dx = tail === 'left' ? -w * 0.1 : w * 0.1;
  const dot = (i: number) =>
    `<circle cx="${round(x + w / 2 + (i - 1) * h * 0.32)}" cy="${round(y + h / 2)}" r="${round(h * 0.09)}" fill="${ink}"/>`;
  return (
    `<path d="M${round(tx - w * 0.08)} ${round(y + h - 4)}L${round(tx + dx)} ${round(y + h * 1.28)}L${round(tx + w * 0.1)} ${round(y + h - 4)}Z" fill="${fill}"/>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${round(h / 2)}" fill="${fill}"/>` +
    dot(0) +
    dot(1) +
    dot(2)
  );
}

/** A voice note drawn as a sound wave. */
export function waveform(cx: number, cy: number, fill: string): string {
  const next = random(41);
  const bars = 35;
  const step = 23;
  let out = '';
  for (let i = 0; i < bars; i++) {
    const envelope = Math.sin((Math.PI * (i + 0.5)) / bars);
    const height = round(30 + envelope * 230 * (0.35 + next() * 0.65));
    const x = cx - (bars * step) / 2 + i * step + 5;
    out += `<rect x="${x}" y="${round(cy - height / 2)}" width="13" height="${height}" fill="${fill}"/>`;
  }
  return out;
}

/** Specks of paper grain, tiled over the whole card. No filters: they taint the canvas. */
export function grain(): string {
  const next = random(7);
  let dark = '';
  let light = '';
  for (let i = 0; i < 130; i++) {
    const speck = `M${Math.floor(next() * 238)} ${Math.floor(next() * 238)}h2v2h-2Z`;
    if (i % 3 === 0) light += speck;
    else dark += speck;
  }
  return `<pattern id="grain" width="240" height="240" patternUnits="userSpaceOnUse"><path d="${dark}" fill="${BLACK}" opacity="0.13"/><path d="${light}" fill="${WHITE}" opacity="0.5"/></pattern>`;
}

export const collage = { paper: PAPER, black: BLACK, orange: ORANGE, yellow: YELLOW, grey: '#b9b3a8' };
