// Original decorations drawn from plain shapes. All positions are fixed or seeded.

import { random, round } from './svg.ts';
import { BULBS } from './theme.ts';

const bulbColor = (index: number) => BULBS[index % BULBS.length] ?? '#ffc65c';

/** A mandarin, the fruit of New Year here, with a leaf. `r` is its radius. */
export function mandarin(cx: number, cy: number, r: number, tilt = 0): string {
  const s = r / 100;
  return `<g transform="translate(${round(cx)} ${round(cy)}) rotate(${tilt}) scale(${round(s * 100) / 100})">
<ellipse cx="0" cy="6" rx="104" ry="96" fill="#f26b1d"/>
<ellipse cx="-4" cy="-2" rx="96" ry="88" fill="#ff8a2a"/>
<ellipse cx="-38" cy="-36" rx="30" ry="20" fill="#ffb56b" transform="rotate(-35 -38 -36)"/>
<circle cx="30" cy="30" r="4" fill="#f26b1d"/><circle cx="52" cy="6" r="4" fill="#f26b1d"/><circle cx="8" cy="52" r="4" fill="#f26b1d"/><circle cx="56" cy="40" r="3" fill="#f26b1d"/>
<path d="M-4 -86Q-2 -106 6 -116" stroke="#6b4a1f" stroke-width="10" stroke-linecap="round" fill="none"/>
<path d="M2 -92C24 -132 74 -134 106 -104C78 -78 32 -72 2 -92Z" fill="#2f9a68"/>
<path d="M8 -93Q48 -108 90 -105" stroke="#1d7049" stroke-width="5" stroke-linecap="round" fill="none"/>
</g>`;
}

/** A four-point sparkle. */
export function sparkle(cx: number, cy: number, r: number, fill: string, opacity = 1): string {
  const k = r * 0.22;
  return `<path d="M${cx} ${cy - r}Q${cx + k} ${cy - k} ${cx + r} ${cy}Q${cx + k} ${cy + k} ${cx} ${cy + r}Q${cx - k} ${cy + k} ${cx - r} ${cy}Q${cx - k} ${cy - k} ${cx} ${cy - r}Z" fill="${fill}" opacity="${opacity}"/>`;
}

export function snow(seed: number, fill: string, opacity: number): string {
  const next = random(seed);
  let out = '';
  for (let i = 0; i < 70; i++) {
    const x = round(next() * 1080);
    const y = round(150 + next() * 1760);
    const r = round(2 + next() * 5);
    out += `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${round(opacity * (0.4 + next() * 0.6) * 10) / 10}"/>`;
  }
  return out;
}

/** A string of fairy lights across the top edge. */
export function garland(cable: string, bulbs: string[] = BULBS): string {
  const spans = 3;
  const width = 1120 / spans;
  let out = '';
  for (let k = 0; k < spans; k++) {
    const x0 = -20 + k * width;
    const x1 = x0 + width;
    const mid = x0 + width / 2;
    out += `<path d="M${round(x0)} 22Q${round(mid)} 170 ${round(x1)} 22" stroke="${cable}" stroke-width="5" fill="none"/>`;
    [0.18, 0.39, 0.61, 0.82].forEach((t, i) => {
      // Point on the same quadratic curve the cable is drawn with.
      const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * mid + t ** 2 * x1;
      const y = (1 - t) ** 2 * 22 + 2 * (1 - t) * t * 170 + t ** 2 * 22;
      const color = bulbs[(k * 4 + i) % bulbs.length] ?? cable;
      out += `<circle cx="${round(x)}" cy="${round(y + 30)}" r="34" fill="${color}" opacity="0.18"/>
<rect x="${round(x - 8)}" y="${round(y - 2)}" width="16" height="16" rx="3" fill="${cable}"/>
<ellipse cx="${round(x)}" cy="${round(y + 30)}" rx="15" ry="21" fill="${color}"/>`;
    });
  }
  return out;
}

export function burst(cx: number, cy: number, r: number, color: string, opacity = 1): string {
  let rays = '';
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * 2 * i) / 14;
    const inner = r * (i % 2 === 0 ? 0.45 : 0.6);
    const outer = r * (i % 2 === 0 ? 1 : 0.86);
    rays += `M${round(cx + Math.cos(a) * inner)} ${round(cy + Math.sin(a) * inner)}L${round(cx + Math.cos(a) * outer)} ${round(cy + Math.sin(a) * outer)}`;
  }
  return `<path d="${rays}" stroke="${color}" stroke-width="10" stroke-linecap="round" fill="none" opacity="${opacity}"/>`;
}

export function moon(cx: number, cy: number, r: number, fill: string): string {
  return `<path d="M${cx + r * 0.2} ${cy - r}A${r} ${r} 0 1 0 ${cx + r * 0.95} ${cy + r * 0.45}A${r * 0.82} ${r * 0.82} 0 0 1 ${cx + r * 0.2} ${cy - r}Z" fill="${fill}"/>`;
}

/** A tree ornament hanging on a thread, ready for an emoji at its centre. */
export function bauble(cx: number, cy: number, r: number, top: number, fill: string, thread: string) {
  return `<path d="M${cx} ${top}V${cy - r - 12}" stroke="${thread}" stroke-width="4"/>
<rect x="${cx - r * 0.18}" y="${cy - r - r * 0.16}" width="${r * 0.36}" height="${r * 0.2}" rx="6" fill="#ffc65c"/>
<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>
<path d="M${cx - r * 0.72} ${cy - r * 0.1}A${r * 0.74} ${r * 0.74} 0 0 1 ${cx - r * 0.1} ${cy - r * 0.73}" stroke="#ffffff" stroke-width="${Math.max(6, r * 0.07)}" stroke-linecap="round" fill="none" opacity="0.75"/>`;
}

/** A wrapped present, 520 wide, with its lid open a crack when `open`. */
export function gift(cx: number, top: number, open: boolean): string {
  const lift = open ? 70 : 0;
  const tilt = open ? -7 : 0;
  return `<g transform="translate(${cx} ${top})">
<rect x="-240" y="190" width="480" height="300" rx="22" fill="#e2487a"/>
<rect x="-240" y="190" width="480" height="46" fill="#c02f62"/>
<rect x="-42" y="190" width="84" height="300" fill="#ffc65c"/>
<g transform="translate(0 ${-lift}) rotate(${tilt} 0 150)">
<rect x="-270" y="110" width="540" height="100" rx="20" fill="#f05c8c"/>
<rect x="-46" y="110" width="92" height="100" fill="#ffd27a"/>
<path d="M0 112C-40 10 -190 0 -170 72C-156 122 -60 116 0 112Z" fill="#ffc65c"/>
<path d="M0 112C40 10 190 0 170 72C156 122 60 116 0 112Z" fill="#ffc65c"/>
<path d="M-38 92C-70 58 -128 50 -132 76C-134 98 -82 98 -38 92Z" fill="#e9a83c"/>
<path d="M38 92C70 58 128 50 132 76C134 98 82 98 38 92Z" fill="#e9a83c"/>
<circle cx="0" cy="104" r="30" fill="#ffd27a"/>
</g>
</g>`;
}

/** A voice note drawn as a sound wave. */
export function waveform(cx: number, cy: number, fill: string): string {
  const next = random(41);
  const bars = 35;
  const step = 24;
  let out = '';
  for (let i = 0; i < bars; i++) {
    const envelope = Math.sin((Math.PI * (i + 0.5)) / bars);
    const height = round(30 + envelope * 230 * (0.35 + next() * 0.65));
    const x = cx - (bars * step) / 2 + i * step + 5;
    out += `<rect x="${x}" y="${round(cy - height / 2)}" width="14" height="${height}" rx="7" fill="${fill}"/>`;
  }
  return out;
}

export const lightColor = bulbColor;
