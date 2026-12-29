// Three mock pages in the new direction, using the demo chat's real numbers.
import { createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
const root = new URL('../../apps/web', import.meta.url).pathname;
const require = createRequire(`${root}/package.json`);
const { chromium, webkit } = require('@playwright/test');
const { buildDemoRecap } = await import(`${root}/src/demo.ts`);

const here = new URL('.', import.meta.url).pathname;
const { art, faces } = JSON.parse(await readFile(`${here}assets.json`, 'utf8'));
const recap = buildDemoRecap();
const { stats, me, friend } = recap;

const PAPER = '#f5f5f5';
const ORANGE = '#f05c0f';
const BLACK = '#141210';
const WHITE = '#f6f5f3';
const POSTER = { x: 66, y: 168, w: 948, h: 1536 };
const RIGHT = POSTER.x + POSTER.w;
const BOTTOM = POSTER.y + POSTER.h;

function glyph(face, c) {
  const found = faces[face][c];
  if (!found) throw new Error(`no glyph for "${c}" in ${face}`);
  return found;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function width(value, face, size, spacing = 0) {
  return Array.from(value).reduce((sum, c) => sum + glyph(face, c)[0], 0) * (size / 1000) + spacing * (value.length - 1);
}

function t(value, x, y, o = {}) {
  const { face = '500', size = 30, fill = BLACK, anchor = 'start', spacing = 0, stretch = 1, skew = 0, stroke = '', weight = 3, first = '' } = o;
  const w = width(value, face, size, spacing) * stretch;
  const left = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
  let cursor = 0;
  let paths = '';
  for (const [i, c] of Array.from(value).entries()) {
    const [advance, d, unit] = glyph(face, c);
    const colour = first && i === 2 ? ` fill="${first}"` : '';
    const edge = stroke ? ` stroke="${stroke}" stroke-width="${weight / ((size / 1000) * unit)}" stroke-linejoin="round"` : '';
    if (d) paths += `<path transform="translate(${cursor.toFixed(0)}) scale(${unit})" d="${d}"${colour}${edge}/>`;
    cursor += advance + (spacing * 1000) / size;
  }
  const s = size / 1000;
  return `<g data-text="${esc(value)}" fill="${stroke ? 'none' : fill}" transform="translate(${left.toFixed(1)} ${y}) skewX(${-skew}) scale(${(s * stretch).toFixed(4)} ${s.toFixed(4)})">${paths}</g>`;
}

const dots = (x, y, filled, fill) =>
  [0, 1, 2, 3, 4].map((i) => `<circle cx="${x + i * 26}" cy="${y}" r="9" fill="${i < filled ? fill : 'none'}" stroke="${fill}" stroke-width="2.5"/>`).join('');

const arrow = (x, y, s, stroke, opacity = 1) =>
  `<path d="M${x} ${y + s}L${x + s} ${y}M${x + s * 0.2} ${y}H${x + s}V${y + s * 0.8}" stroke="${stroke}" stroke-width="${s * 0.17}" fill="none" opacity="${opacity}"/>`;

const wedge = (x1, y1, x2, y2, half, fill) => {
  const [dx, dy] = [x2 - x1, y2 - y1];
  const n = half / Math.hypot(dx, dy);
  return `<path d="M${x1} ${y1}L${x2 - dy * n} ${y2 + dx * n}L${x2 + dy * n} ${y2 - dx * n}Z" fill="${fill}"/>`;
};

/** Thin rounded rules that run in from the poster edge. */
const rules = (stroke) =>
  `<path d="M${POSTER.x} 640Q${POSTER.x + 52} 668 ${POSTER.x + 52} 730V1060Q${POSTER.x + 52} 1122 ${POSTER.x} 1150M${RIGHT - 170} ${BOTTOM}V${BOTTOM - 80}Q${RIGHT - 166} ${BOTTOM - 114} ${RIGHT - 120} ${BOTTOM - 116}H${RIGHT}" stroke="${stroke}" stroke-width="2" fill="none" opacity="0.85"/>`;

function calendar(date, left, top, fill, ring) {
  const [year, month, chosen] = date.split('-').map(Number);
  const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const name = new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, 1)).toLowerCase();
  let out = t(`${name} ${year}`, left + 105, top - 14, { size: 22, fill, anchor: 'middle' });
  for (let day = 1; day <= days; day++) {
    const slot = offset + day - 1;
    const x = left + (slot % 7) * 35;
    const y = top + 14 + Math.floor(slot / 7) * 27;
    if (day === chosen) out += `<circle cx="${x}" cy="${y - 7}" r="17" fill="${ring}"/>`;
    out += t(String(day), x, y, { size: 19, face: '700', fill, anchor: 'middle' });
  }
  return out;
}

function tag(label) {
  const w = width(label, 'wide', 40) + 76;
  return `<path d="M${POSTER.x + 22} 1746H${POSTER.x + w + 22}L${POSTER.x + w} 1818H${POSTER.x}Z" fill="${ORANGE}"/>` +
    t(label, POSTER.x + 38, 1797, { face: 'wide', size: 40, fill: '#ffffff', skew: 10 });
}

/** The page around the poster: marks in the corners, tag, names. */
function page(number, inside, names = `${me} & ${friend}`) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">`,
    `<defs><pattern id="grain" width="384" height="384" patternUnits="userSpaceOnUse"><image href="${art.grain}" width="384" height="384"/></pattern><clipPath id="poster"><rect x="${POSTER.x}" y="${POSTER.y}" width="${POSTER.w}" height="${POSTER.h}"/></clipPath></defs>`,
    `<rect width="1080" height="1920" fill="${PAPER}"/>`,
    t('20', 66, 82, { face: '900', size: 40, spacing: 1 }),
    t('26', 66, 116, { face: '900', size: 40, spacing: 1 }),
    t('BR', RIGHT, 108, { face: 'wide', size: 48, anchor: 'end', skew: 22, stretch: 1.1 }),
    inside,
    number ? tag(`PAGE ${String(number).padStart(2, '0')}`) : '',
    t(names.toLowerCase(), 540, 1868, { face: '300', size: 32, spacing: 9, anchor: 'middle' }),
    t('demo with a made-up chat', RIGHT, 1795, { face: '500', size: 26, anchor: 'end', fill: '#5a5652' }),
    `<rect width="1080" height="1920" fill="url(#grain)"/>`,
    '</svg>',
  ].join('');
}

const border = (fill) => `<rect x="${POSTER.x - 10}" y="${POSTER.y - 10}" width="${POSTER.w + 20}" height="${POSTER.h + 20}" fill="${fill}"/>`;

/** A flat field on top that melts into the print below it. */
function ground(print, field, artTop, edge = ORANGE, foot = 1520) {
  return `${border(edge)}<g clip-path="url(#poster)"><rect x="${POSTER.x}" y="${POSTER.y}" width="${POSTER.w}" height="${POSTER.h}" fill="${field}"/>` +
    `<image href="${print}" x="${POSTER.x - 6}" y="${artTop}" width="960" height="1180"/>` +
    `<linearGradient id="down" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${field}"/><stop offset="1" stop-color="${field}" stop-opacity="0"/></linearGradient>` +
    `<linearGradient id="up" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${field}"/><stop offset="1" stop-color="${field}" stop-opacity="0"/></linearGradient>` +
    `<rect x="${POSTER.x}" y="${POSTER.y}" width="${POSTER.w}" height="${500 - POSTER.y}" fill="${field}"/>` +
    `<rect x="${POSTER.x}" y="499" width="${POSTER.w}" height="170" fill="url(#down)"/>` +
    `<rect x="${POSTER.x}" y="${foot - 150}" width="${POSTER.w}" height="151" fill="url(#up)"/>` +
    `<rect x="${POSTER.x}" y="${foot}" width="${POSTER.w}" height="${BOTTOM - foot}" fill="${field}"/></g>`;
}

const header = (fill) =>
  t('20', POSTER.x + 46, POSTER.y + 52, { size: 22, fill }) +
  t('26', POSTER.x + 46, POSTER.y + 76, { size: 22, fill }) +
  t('bestie recap · demo', 540, POSTER.y + 56, { size: 24, spacing: 2, fill, anchor: 'middle' }) +
  t('BR', RIGHT - 44, POSTER.y + 60, { face: 'wide', size: 22, fill, anchor: 'end', skew: 22 });

/** A word far too big for the page, running up the right edge and off it. */
const giant = (word, fill) =>
  `<g clip-path="url(#poster)"><g transform="rotate(-90 ${RIGHT + 34} 1120)">${t(word, RIGHT + 34, 1120, { face: '700', size: 250, fill, anchor: 'middle' })}</g></g>`;

const day = stats.busiestDay;
const busiest = page(5, [
  ground(art.flames, ORANGE, 500, BLACK),
  header(WHITE),
  t('./Saturday.', 116, 372, { face: '700', size: 88, fill: WHITE, first: BLACK }),
  t('that day you two sent each other 193 messages', 118, 424, { size: 22, fill: WHITE }),
  dots(128, 494, 2, WHITE),
  t(String(day.count), 964, 376, { face: '700', size: 170, fill: WHITE, anchor: 'end' }),
  t('messages in one day', 962, 420, { size: 26, fill: WHITE, anchor: 'end' }),
  t('14 march', 962, 456, { face: '700', size: 26, fill: BLACK, anchor: 'end' }),
  wedge(352, 700, 366, 624, 13, WHITE), wedge(378, 724, 434, 670, 15, BLACK), wedge(394, 758, 470, 740, 13, WHITE),
  arrow(150, 900, 46, WHITE), arrow(204, 846, 46, WHITE, 0.75), arrow(258, 792, 46, WHITE, 0.45),
  giant('march', WHITE),
  calendar(day.date, 560, 1500, WHITE, BLACK),
  rules(WHITE),
  t('4% of your whole year', 116, 1570, { face: '700', size: 34, fill: WHITE }),
  t('your busiest day, so it gets the fire', 116, 1608, { size: 22, fill: WHITE }),
  `<path d="M116 1630H510" stroke="${WHITE}" stroke-width="2"/>`,
  t('print: Tsukioka Yoshitoshi, “Moon in the Flame”, 1886', 540, BOTTOM - 26, { size: 20, fill: WHITE, anchor: 'middle' }),
].join(''));

const night = stats.latestNight;
const late = page(8, [
  ground(art.night, BLACK, 230, ORANGE, 1410),
  header(WHITE),
  t('./Night.', 116, 372, { face: '700', size: 88, fill: WHITE, first: ORANGE }),
  t('4:47 a.m., and still up', 118, 424, { size: 22, fill: WHITE }),
  dots(128, 494, 3, WHITE),
  t(night.time, 964, 376, { face: '700', size: 132, fill: WHITE, anchor: 'end' }),
  t(`${night.sender === 'me' ? me : friend} was still typing`, 962, 420, { size: 26, fill: WHITE, anchor: 'end' }),
  t('3 october', 962, 456, { face: '700', size: 26, fill: ORANGE, anchor: 'end' }),
  wedge(424, 774, 376, 732, 13, WHITE), wedge(452, 758, 456, 680, 15, ORANGE), wedge(482, 774, 538, 734, 13, WHITE),
  giant('october', WHITE),
  calendar(night.date, 560, 1500, WHITE, ORANGE),
  rules(WHITE),
  t('the latest night', 116, 1570, { face: '700', size: 34, fill: WHITE }),
  t('while everyone else was asleep', 116, 1608, { size: 22, fill: WHITE }),
  `<path d="M116 1630H510" stroke="${WHITE}" stroke-width="2"/>`,
  t('print: Tsukioka Yoshitoshi, “11 p.m.”, 1880', 540, BOTTOM - 26, { size: 20, fill: WHITE, anchor: 'middle' }),
].join(''));

/** Glyph outlines as closed runs of closely spaced points, in font units. */
function contours(d) {
  const out = [];
  let run = [];
  let pen = [0, 0];
  for (const [, command, body] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = body.trim().split(/\s+/).map(Number);
    if (command === 'M') {
      pen = [n[0], n[1]];
      run = [pen];
      out.push(run);
      continue;
    }
    const points = [pen];
    if (command === 'Z') points.push(run[0]);
    else for (let i = 0; i < n.length; i += 2) points.push([n[i], n[i + 1]]);
    const end = points.at(-1);
    const steps = Math.max(6, Math.ceil(Math.hypot(end[0] - pen[0], end[1] - pen[1]) / 14));
    for (let step = 1; step <= steps; step++) {
      let level = points;
      const k = step / steps;
      while (level.length > 1) level = level.slice(1).map((p, i) => [level[i][0] + (p[0] - level[i][0]) * k, level[i][1] + (p[1] - level[i][1]) * k]);
      run.push(level[0]);
    }
    pen = end;
  }
  return out;
}

/** Rows of a word stretched to one box, then pushed through one flowing field. */
function liquid(word, top, rowHeight, gap, count, fill) {
  const shapes = [];
  let cursor = 0;
  for (const c of word) {
    const [advance, d, unit] = faces.wide[c];
    for (const run of contours(d)) shapes.push(run.map(([x, y]) => [cursor + x * unit, y * unit]));
    cursor += c === ' ' ? advance * 1.9 : advance;
  }
  const xs = shapes.flat().map((p) => p[0]);
  const ys = shapes.flat().map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const bottom = top + count * rowHeight + (count - 1) * gap;
  const fade = (v, a, b, over) => Math.max(0, Math.min(1, Math.min(v - a, b - v) / over));
  let d = '';
  for (let row = 0; row < count; row++) {
    const rowTop = top + row * (rowHeight + gap);
    for (const run of shapes) {
      d += `M${run.map(([x, y]) => {
        const px = POSTER.x + ((x - x0) / (x1 - x0)) * POSTER.w;
        const py = rowTop + ((y - y0) / (y1 - y0)) * rowHeight;
        const dx = 22 * Math.sin(py * 0.021 + px * 0.004 + 0.6) * Math.sin(px * 0.0062 + 2.1) * fade(px, POSTER.x, RIGHT, 170);
        const dy = (24 * Math.sin(px * 0.0094 + 1.9 * Math.sin(py * 0.0085)) + 10 * Math.sin(px * 0.023 + py * 0.017)) * Math.sin(px * 0.0041 + 0.9) * fade(py, top - 30, bottom + 30, 70) * fade(px, POSTER.x, RIGHT, 190);
        return `${(px + dx).toFixed(1)} ${(py + dy).toFixed(1)}`;
      }).join('L')}Z`;
    }
  }
  return `<g data-text="${word}"><path d="${d}" fill="${fill}"/></g>`;
}

const B = { top: 858, height: 720 };
const WORDS = {
  warai: ['laughter', ['WA', 'RAI']], tsuzuku: ['keep going', ['TSU', 'ZUKU']], koe: ['voice', ['KO', 'E']],
  yoru: ['night', ['YO', 'RU']], asa: ['morning', ['A', 'SA']], hayai: ['fast', ['HA', 'YAI']], tomo: ['friend', ['TO', 'MO']],
};

/** Plain counts, no models. The stat furthest past its own line wins; 1 is the line. */
function pickKanji(s) {
  const hours = (list) => list.reduce((sum, h) => sum + s.byHour[h], 0) / s.total;
  const laughs = s.topEmojis.overall.filter((e) => ['😂', '🤣'].includes(e.emoji)).reduce((sum, e) => sum + e.count, 0);
  const slower = Math.max(s.replyTime.me?.medianSeconds ?? Infinity, s.replyTime.friend?.medianSeconds ?? Infinity);
  const [kanji, strength] = [
    ['warai', laughs / s.total / 0.05],
    ['tsuzuku', (s.longestStreak?.days ?? 0) / 30],
    ['koe', (s.voice.count.me + s.voice.count.friend) / s.total / 0.03],
    ['yoru', hours([22, 23, 0, 1, 2, 3, 4]) / 0.15],
    ['asa', hours([5, 6, 7, 8, 9]) / 0.15],
    ['hayai', 120 / slower],
  ].sort((a, b) => b[1] - a[1])[0];
  return strength >= 1 ? kanji : 'tomo';
}

function coverPage({ names, kanji, field, ink, print, fact, credit }) {
  const [meaning, lines] = WORDS[kanji];
  const split = 474;
  const mid = (POSTER.x + split) / 2;
  const emojiLeft = mid - (width(fact[0], '700', 34) + (fact.emoji ? 48 : 0)) / 2;
  return page(0, [
    t('HAPPY NEW YEAR', 540, 196, { face: '300', size: 30, spacing: 34, anchor: 'middle' }),
    liquid('2K26 RECAP', 238, 102, 9, 5, ORANGE),
    `<rect x="${POSTER.x}" y="${B.top}" width="${split - POSTER.x}" height="${B.height}" fill="${field}"/>`,
    t('your year in one Japanese word', mid, B.top + 58, { size: 22, fill: WHITE, anchor: 'middle' }),
    lines.map((part, i) => t(part, mid, B.top + 260 + i * 172, { face: '900', size: 190, fill: ink, anchor: 'middle' })).join(''),
    t(`${kanji} · ${meaning}`, mid, B.top + 525, { face: '700', size: 40, fill: WHITE, anchor: 'middle' }),
    fact.emoji ? `<text x="${emojiLeft}" y="${B.top + 646}" font-size="34" font-family="Apple Color Emoji, Noto Color Emoji">${fact.emoji}</text>` : '',
    t(fact[0], emojiLeft + (fact.emoji ? 48 : 0), B.top + 646, { face: '700', size: 34, fill: WHITE }),
    t(fact[1], mid, B.top + 684, { size: 22, fill: WHITE, anchor: 'middle' }),
    `<clipPath id="print"><rect x="${split + 12}" y="${B.top}" width="${RIGHT - split - 12}" height="${B.height}"/></clipPath>`,
    `<g clip-path="url(#print)">${print}</g>`,
    t(credit, RIGHT, B.top + B.height + 30, { size: 19, fill: '#5a5652', anchor: 'end' }),
    t('thanks for a year of', 540, 1660, { face: '300', size: 34, spacing: 13, anchor: 'middle' }),
    t('chats during 2026!!', 540, 1708, { face: '300', size: 34, spacing: 13, anchor: 'middle' }),
  ].join(''), names);
}

// A second made-up pair, night owls, to show that the cover changes with the numbers.
const owls = {
  total: 3000,
  byHour: [240, 180, 80, 30, 10, 0, 0, 0, 0, 0, 155, 155, 155, 155, 155, 155, 155, 155, 155, 155, 155, 155, 300, 300],
  topEmojis: { overall: [] },
  longestStreak: { days: 12 },
  voice: { count: { me: 20, friend: 15 } },
  replyTime: { me: { medianSeconds: 600 }, friend: { medianSeconds: 540 } },
};
if (pickKanji(stats) !== 'warai' || pickKanji(owls) !== 'yoru') throw new Error('the rule no longer gives the captions written here');

const cover = coverPage({
  names: `${me} & ${friend}`,
  kanji: pickKanji(stats),
  field: ORANGE,
  ink: WHITE,
  print: `<image href="${art.smile}" x="470" y="${B.top}" width="560" height="${B.height}"/>`,
  fact: Object.assign(['713 times', 'between the two of you'], { emoji: '😂' }),
  credit: 'print: Tsukioka Yoshitoshi, “Delighted”, 1888',
});
const coverOwls = coverPage({
  names: 'Noor & Kai',
  kanji: pickKanji(owls),
  field: BLACK,
  ink: ORANGE,
  print: `<image href="${art.night}" x="366" y="${B.top - 212}" width="768" height="944"/>`,
  fact: ['38% of messages', 'sent from 10 pm to 5 am'],
  credit: 'print: Tsukioka Yoshitoshi, “11 p.m.”, 1880',
});

const pages = { cover, coverOwls, busiestDay: busiest, latestNight: late };
// ---- Data pages: activity grid, streak, word of the year, reactions ----
const core = `${root}/../../packages/core/src`;
const { createLocalClock } = await import(`${core}/clock.ts`);
const { countableWords } = await import(`${core}/words.ts`);
const { createSampleChat } = await import(`${core}/sample/index.ts`);
const chat = createSampleChat();
const clock = createLocalClock(chat.timeZone);
const inYear = chat.messages
  .map((m) => ({ ...m, local: clock(m.timestamp) }))
  .filter((m) => m.local.date >= chat.period.from && m.local.date < chat.period.to);

const perDay = new Map();
for (const m of inYear) perDay.set(m.local.date, (perDay.get(m.local.date) ?? 0) + 1);
const ranked = [...perDay.values()].sort((a, b) => a - b);
const quartile = [0.25, 0.5, 0.75].map((q) => ranked[Math.floor(q * (ranked.length - 1))]);
const level = (date) => {
  const n = perDay.get(date) ?? 0;
  return n === 0 ? 0 : 1 + quartile.filter((edge) => n > edge).length;
};
const HEAT = ['#2e2a26', '#6b3013', '#a8440f', ORANGE, '#ffc79e'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const weekday = (date) => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
const dayMonth = (date) => `${Number(date.slice(8))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
const streak = stats.longestStreak;
const inStreak = (date) => date >= streak.from && date <= streak.to;

const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const emoji = (char, x, y, size, anchor = 'middle') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" font-family="Apple Color Emoji, Noto Color Emoji">${char}</text>`;
const board = () => border(ORANGE) + rect(POSTER.x, POSTER.y, POSTER.w, POSTER.h, BLACK) + header(WHITE);

/** Weeks as columns, Monday at the top, like a contribution graph. Three rows of four months. */
function yearGrid(left, top, pitch, cell) {
  const upTo = [...perDay.keys()].sort().at(-1);
  let out = '';
  [0, 4, 8].forEach((firstMonth, block) => {
    const y0 = top + block * (7 * pitch + 45);
    const start = Date.UTC(2026, firstMonth, 1);
    const end = Date.UTC(2026, firstMonth + 4, 1);
    const offset = weekday(iso(start));
    for (let ms = start; ms < end; ms += 86_400_000) {
      const date = iso(ms);
      const slot = (ms - start) / 86_400_000 + offset;
      const x = left + Math.floor(slot / 7) * pitch;
      const y = y0 + (slot % 7) * pitch;
      out += date > upTo
        ? rect(x + 1, y + 1, cell - 2, cell - 2, 'none', 'rx="6" stroke="#4a433d" stroke-width="2"')
        : rect(x, y, cell, cell, HEAT[level(date)], `rx="6"${inStreak(date) ? ` stroke="${WHITE}" stroke-width="3"` : ''}`);
      if (date.endsWith('-01')) out += t(MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3), x, y0 - 12, { size: 22, fill: WHITE });
    }
    [['m', 0], ['w', 2], ['f', 4]].forEach(([label, row]) => {
      out += t(label, left - 22, y0 + row * pitch + cell - 10, { size: 18, fill: '#8d857d', anchor: 'middle' });
    });
  });
  return out;
}

const active = perDay.size;
const grid = page(3, [
  board(),
  t('./Day by day.', 116, 372, { face: '700', size: 80, fill: WHITE, first: ORANGE }),
  t(String(active), 964, 376, { face: '700', size: 150, fill: WHITE, anchor: 'end' }),
  t('days you talked', 962, 420, { size: 26, fill: WHITE, anchor: 'end' }),
  t(`you talked on ${active} days of the year`, 118, 424, { size: 22, fill: WHITE }),
  yearGrid(146, 546, 43, 37),
  t('quiet', 116, 1622, { size: 20, fill: WHITE }),
  HEAT.map((fill, i) => rect(186 + i * 34, 1602, 26, 26, fill, 'rx="5"')).join(''),
  t('loud', 366, 1622, { size: 20, fill: WHITE }),
  rect(560, 1602, 26, 26, 'none', `rx="5" stroke="${WHITE}" stroke-width="3"`),
  t(`your ${streak.days}-day streak`, 600, 1622, { size: 20, fill: WHITE }),
  t(`loudest day: ${dayMonth(stats.busiestDay.date)}, ${stats.busiestDay.count} messages`, 540, BOTTOM - 26, { size: 20, fill: WHITE, anchor: 'middle' }),
].join(''));

function miniStreak(left, top, pitch) {
  const start = Date.parse(streak.from);
  const offset = weekday(streak.from);
  return Array.from({ length: streak.days }, (_, i) => {
    const slot = i + offset;
    return rect(left + Math.floor(slot / 7) * pitch, top + (slot % 7) * pitch, pitch - 4, pitch - 4, HEAT[level(iso(start + i * 86_400_000))], 'rx="3"');
  }).join('');
}

const roll = page(6, [
  board(),
  `<image href="${art.carp}" x="${POSTER.x}" y="494" width="${POSTER.w}" height="1002" preserveAspectRatio="xMidYMid slice"/>`,
  t('./On a roll.', 116, 372, { face: '700', size: 80, fill: WHITE, first: ORANGE }),
  t(String(streak.days), 964, 376, { face: '700', size: 170, fill: WHITE, anchor: 'end' }),
  t('days in a row', 962, 420, { size: 26, fill: WHITE, anchor: 'end' }),
  t(`${dayMonth(streak.from)} - ${dayMonth(streak.to)}`, 962, 456, { face: '700', size: 26, fill: ORANGE, anchor: 'end' }),
  t(`${streak.days} days straight, not one missed`, 118, 424, { size: 22, fill: WHITE }),
  t('koi no takinobori', 116, 1568, { face: '700', size: 36, fill: WHITE }),
  t('a carp climbing the falls:', 116, 1606, { size: 22, fill: WHITE }),
  t('a Japanese saying for strong momentum', 116, 1636, { size: 22, fill: WHITE }),
  miniStreak(700, 1510, 20),
  t('print: Yashima Gakutei, “Red Carp Ascending a Waterfall”, 1820s', 540, BOTTOM - 26, { size: 20, fill: WHITE, anchor: 'middle' }),
].join(''));

// The word: counted again from the demo text with the same tokenizer core uses.
const words = new Map();
for (const m of inYear) {
  for (const word of countableWords(m.text ?? '')) {
    const entry = words.get(word) ?? { total: 0, me: 0, friend: 0, months: new Array(12).fill(0) };
    entry.total++;
    entry[m.sender]++;
    entry.months[m.local.month - 1]++;
    words.set(word, entry);
  }
}
const [[topWord, top]] = [...words].sort((a, b) => b[1].total - a[1].total);
if (topWord !== stats.topWord.word || top.total !== stats.topWord.count) throw new Error('word count differs from core');
const peak = top.months.indexOf(Math.max(...top.months));

/** Two people's shares of one total, as one bar with both names. */
function split(y, mine, theirs, onDark) {
  const ink = onDark ? WHITE : BLACK;
  const other = onDark ? WHITE : BLACK;
  const cut = POSTER.x + 60 + ((POSTER.w - 120) * mine) / (mine + theirs);
  return rect(POSTER.x + 60, y, cut - POSTER.x - 64, 34, ORANGE) +
    rect(cut + 4, y, RIGHT - 60 - cut - 4, 34, other) +
    t(`${me} ${mine}`, POSTER.x + 60, y + 72, { face: '700', size: 28, fill: ink }) +
    t(`${theirs} ${friend}`, RIGHT - 60, y + 72, { face: '700', size: 28, fill: ink, anchor: 'end' });
}

const word = page(11, [
  t('WORD OF THE YEAR', 540, 196, { face: '300', size: 30, spacing: 24, anchor: 'middle' }),
  liquid(topWord.toUpperCase(), 236, 136, 12, 4, ORANGE),
  t(`${top.total} times`, 540, 950, { face: '700', size: 92, anchor: 'middle' }),
  t('the word you two used most this year', 540, 1008, { size: 24, anchor: 'middle' }),
  split(1080, top.me, top.friend, false),
  top.months.map((n, i) => {
    const h = (270 * n) / top.months[peak];
    return rect(POSTER.x + 60 + i * 70, 1500 - h, 56, h, i === peak ? ORANGE : BLACK) +
      t(MONTHS[i][0], POSTER.x + 88 + i * 70, 1536, { size: 22, anchor: 'middle' });
  }).join(''),
  t(`said most in ${MONTHS[peak]}`, 540, 1610, { face: '700', size: 32, anchor: 'middle' }),
].join(''));

// Reactions are not in the sample chat, so they are invented here, with a fixed seed.
let seed = 7;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let v = Math.imul(seed ^ (seed >>> 15), seed | 1);
  v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
  return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
};
const CHOICES = [['❤️', 40], ['🤣', 31], ['👍', 14], ['🔥', 9], ['😭', 6]];
const reacted = { total: 0, me: 0, friend: 0, byEmoji: new Map(), byDate: new Map() };
for (const m of inYear) {
  const by = m.sender === 'me' ? 'friend' : 'me';
  if (random() >= (by === 'friend' ? 0.16 : 0.11) * (m.local.date === stats.busiestDay.date ? 1.6 : 1)) continue;
  let roll = random() * 100;
  const [char] = CHOICES.find(([, weight]) => (roll -= weight) < 0);
  reacted.total++;
  reacted[by]++;
  reacted.byEmoji.set(char, (reacted.byEmoji.get(char) ?? 0) + 1);
  reacted.byDate.set(m.local.date, (reacted.byDate.get(m.local.date) ?? 0) + 1);
}
const [favourite, ...others] = [...reacted.byEmoji].sort((a, b) => b[1] - a[1]);
const [bestDate, bestCount] = [...reacted.byDate].sort((a, b) => b[1] - a[1])[0];

const reactions = page(12, [
  board(),
  t('./Reactions.', 116, 372, { face: '700', size: 80, fill: WHITE, first: ORANGE }),
  t(String(reacted.total), 964, 376, { face: '700', size: 150, fill: WHITE, anchor: 'end' }),
  t('between you two', 962, 420, { size: 26, fill: WHITE, anchor: 'end' }),
  t(`${reacted.total} times, one of you answered with a feeling`, 118, 424, { size: 22, fill: WHITE }),
  emoji(favourite[0], 340, 800, 300),
  t(`${favourite[1]}`, 940, 700, { face: '700', size: 140, fill: ORANGE, anchor: 'end' }),
  t('your favourite one', 940, 750, { size: 26, fill: WHITE, anchor: 'end' }),
  others.map(([char, n], i) => {
    const y = 940 + i * 92;
    return emoji(char, 150, y + 20, 56) +
      rect(204, y - 20, (620 * n) / favourite[1], 42, ORANGE) +
      t(String(n), 940, y + 12, { face: '700', size: 36, fill: WHITE, anchor: 'end' });
  }).join(''),
  t('who reacts more', 126, 1350, { face: '300', size: 26, spacing: 6, fill: WHITE }),
  split(1378, reacted.me, reacted.friend, true),
  t(`${dayMonth(bestDate)}: ${bestCount} in one day`, 126, 1568, { face: '700', size: 36, fill: WHITE }),
  t(`about 1 message in ${Math.round(inYear.length / reacted.total)} got one`, 126, 1612, { size: 24, fill: WHITE }),
].join(''));

/** For each person, the habit where they stand out most against the other. */
function traits(who) {
  const them = who === 'me' ? 'friend' : 'me';
  const laughs = (p) => stats.topEmojis[p].filter((e) => ['😂', '🤣'].includes(e.emoji)).reduce((sum, e) => sum + e.count, 0);
  const reply = (p) => stats.replyTime[p].medianSeconds;
  const wait = reply(who) < 90 ? `${Math.round(reply(who))} seconds` : `${Math.round(reply(who) / 60)} minutes`;
  return [
    ['iidashippe', 'the one who says it first', stats.conversations.startedBy[who] / stats.conversations.startedBy[them], `started ${stats.conversations.startedBy[who]} of ${stats.conversations.total} chats`],
    ['sokuresu', 'answers straight away', reply(them) / reply(who), `usually replies within ${wait}`],
    ['warai-jōgo', 'laughs easily', laughs(who) / laughs(them), `sent ${laughs(who)} laughing faces`],
    ['oshaberi', 'the chatterbox', stats.bySender[who] / stats.bySender[them], `sent ${stats.bySender[who]} messages`],
    ['aizuchi', 'always shows they are listening', reacted[who] / reacted[them], `reacted ${reacted[who]} times`],
  ].sort((a, b) => b[2] - a[2]);
}
const mine = traits('me')[0];
const theirs = traits('friend').find(([w]) => w !== mine[0]);

function person(name, [word, meaning, , reason], top, ink) {
  const size = Math.min(170, (170 * 820) / width(word, '900', 170));
  return t(name.toLowerCase(), 126, top, { face: '300', size: 40, spacing: 10, fill: ink }) +
    t(word, 122, top + 190, { face: '900', size, fill: ink }) +
    t(meaning, 126, top + 270, { face: '700', size: 40, fill: ink }) +
    t(reason, 126, top + 322, { size: 28, fill: ink });
}

const people = page(2, [
  border(BLACK),
  rect(POSTER.x, POSTER.y, POSTER.w, POSTER.h, ORANGE),
  rect(POSTER.x, 1060, POSTER.w, BOTTOM - 1060, BLACK),
  header(WHITE),
  t('./You two.', 116, 372, { face: '700', size: 88, fill: WHITE, first: BLACK }),
  t('one Japanese word each, from your habits', 118, 424, { size: 24, fill: WHITE }),
  person(me, mine, 560, WHITE),
  person(friend, theirs, 1180, WHITE),
  t('compared with each other, not with anyone else', 540, BOTTOM - 26, { size: 20, fill: WHITE, anchor: 'middle' }),
].join(''));

console.log({ mine: mine.slice(0, 2), theirs: theirs.slice(0, 2), active, topWord, top: top.total, reactions: reacted.total, favourite, bestDate, bestCount });
const dataPages = { people, grid, streak: roll, word, reactions };

const url = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

// The app exports by drawing the SVG on a canvas, so do exactly that, from a cold start,
// in both engines, and check that the print really is in the pixels.
for (const engine of [chromium, webkit]) {
  for (const [name, svg] of Object.entries({ ...pages, ...dataPages })) {
    const browser = await engine.launch();
    const tab = await browser.newPage();
    const result = await tab.evaluate(async (source) => {
      const image = new Image();
      const start = performance.now();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      // Spread of brightness inside the artwork: a missing print is one flat colour.
      const data = context.getImageData(200, 1000, 600, 500).data;
      let sum = 0, square = 0, count = 0;
      for (let i = 0; i < data.length; i += 16) {
        const v = (data[i] + data[i + 1] + data[i + 2]) / 3;
        sum += v; square += v * v; count++;
      }
      return { png: canvas.toDataURL('image/png'), spread: Math.sqrt(square / count - (sum / count) ** 2), ms: performance.now() - start };
    }, url(svg));
    const bytes = Buffer.from(result.png.split(',')[1], 'base64');
    await writeFile(`${here}${name}-${engine.name()}.png`, bytes);
    console.log(engine.name(), name, 'spread', Math.round(result.spread), 'PNG', Math.round(bytes.length / 1024), 'KB', Math.round(result.ms), 'ms, svg url', Math.round(url(svg).length / 1024), 'KB');
    await browser.close();
  }
}

const browser = await chromium.launch();
const order = ['cover', 'coverOwls', 'people', 'grid', 'busiestDay', 'streak', 'latestNight', 'word', 'reactions'];
const tab = await browser.newPage({ viewport: { width: 5 * 432 + 6 * 24, height: 2 * 768 + 3 * 24 }, deviceScaleFactor: 1.5 });
const shots = await Promise.all(order.map(async (n) => `<img src="data:image/png;base64,${(await readFile(`${here}${n}-chromium.png`)).toString('base64')}" width="432">`));
await tab.setContent(`<body style="margin:0;padding:24px;background:#2b2723;display:flex;flex-wrap:wrap;gap:24px">${shots.join('')}`);
await tab.screenshot({ path: `${here}all-pages.jpg`, type: 'jpeg', quality: 90 });
await browser.close();
