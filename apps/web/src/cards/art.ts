// Prints, grain and the small shapes drawn on top of them. Positions are fixed or seeded, so a card
// looks the same every time.

import { PRINTS, type PrintName } from './prints.ts';
import { random, round } from './svg.ts';

/** Draws one print, at its own size unless given another. */
export function print(name: PrintName, x: number, y: number, width?: number, height?: number) {
  const art = PRINTS[name];
  return `<image href="${art.href}" x="${x}" y="${y}" width="${width ?? art.width}" height="${height ?? art.height}" preserveAspectRatio="xMidYMid slice"/>`;
}

/**
 * Paper grain tiled over the whole card. Don't use SVG filters here, they taint the export canvas.
 */
export function grain(): string {
  const { href, width, height } = PRINTS.grain;
  return `<pattern id="grain" width="${width}" height="${height}" patternUnits="userSpaceOnUse"><image href="${href}" width="${width}" height="${height}"/></pattern>`;
}

/** A gradient fade, so a print can blend into a flat background at its edges. */
export function fade(id: string, color: string, x: number, y: number, w: number, h: number, up = false) {
  const [from, to] = up ? [1, 0] : [0, 1];
  return (
    `<linearGradient id="${id}" x1="0" y1="${from}" x2="0" y2="${to}"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>` +
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${id})"/>`
  );
}

export function box(x: number, y: number, w: number, h: number, fill: string, radius = 0): string {
  const corner = radius ? ` rx="${radius}"` : '';
  return `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}"${corner} fill="${fill}"/>`;
}

/** The magazine "next page" arrow, pointing up and right. */
export function arrow(x: number, y: number, size: number, stroke: string, opacity = 1): string {
  return `<path d="M${x} ${y + size}L${x + size} ${y}M${x + size * 0.2} ${y}H${x + size}V${y + size * 0.8}" stroke="${stroke}" stroke-width="${round(size * 0.17)}" fill="none" opacity="${opacity}"/>`;
}

/** A wedge shape for emphasis, pointed at the first end. */
export function wedge(x1: number, y1: number, x2: number, y2: number, half: number, fill: string) {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const n = half / Math.hypot(dx, dy);
  return `<path d="M${x1} ${y1}L${round(x2 - dy * n)} ${round(y2 + dx * n)}L${round(x2 + dy * n)} ${round(y2 - dx * n)}Z" fill="${fill}"/>`;
}

/** A thin rounded line coming in from the poster's left edge. */
export function rule(stroke: string): string {
  return `<path d="M66 640Q118 668 118 730V1060Q118 1122 66 1150" stroke="${stroke}" stroke-width="2" fill="none" opacity="0.85"/>`;
}

/** A voice message drawn as a sound wave. */
export function waveform(cx: number, cy: number, fill: string): string {
  const next = random(41);
  const bars = 35;
  const step = 23;
  let out = '';
  for (let i = 0; i < bars; i++) {
    const envelope = Math.sin((Math.PI * (i + 0.5)) / bars);
    const height = round(30 + envelope * 230 * (0.35 + next() * 0.65));
    const x = cx - (bars * step) / 2 + i * step + 5;
    out += box(x, cy - height / 2, 13, height, fill);
  }
  return out;
}
