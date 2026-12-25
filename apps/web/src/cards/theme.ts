/**
 * "Mandarins and fairy lights": the smell and glow of a Central Asian New Year, on
 * deep plum, pine, berry and cream. Text colours are checked against both ends of
 * each gradient in apps/web/test.
 */
export interface Theme {
  /** Vertical gradient, top then bottom. */
  bg: [string, string];
  ink: string;
  /** Secondary text. */
  soft: string;
  /** Large text and highlights. */
  accent: string;
  /** Chart colours: `me` is always tangerine-led and `friend` always the cool one. */
  me: string;
  friend: string;
  /** Text set inside a filled series shape. */
  onSeries: string;
  /** Bars that are not the highlight. */
  muted: string;
  /** Hairlines and panel outlines. */
  line: string;
  /** Falling snow: it has to be white on the light cards to be visible at all. */
  snow: { fill: string; opacity: number };
  /** Fairy lights along the top, picked to show against this background. */
  bulbs: string[];
}

export const BULBS = ['#ff8a3d', '#ffc65c', '#ff6f91', '#5fd3b3', '#fff1c9'];

const PLUM_INK = '#2a0e33';
const CREAM = '#fff5e6';

const dark = {
  ink: CREAM,
  me: '#ef751c',
  friend: '#1fae8c',
  onSeries: PLUM_INK,
  snow: { fill: CREAM, opacity: 0.3 },
  bulbs: BULBS,
};

const light = {
  ink: PLUM_INK,
  soft: '#4a2344',
  snow: { fill: '#ffffff', opacity: 0.7 },
};

export const themes = {
  plum: {
    ...dark,
    bg: ['#2a0e33', '#4b1945'],
    soft: '#e9cfe0',
    accent: '#ffb45c',
    muted: '#9a6a93',
    line: '#7a4a74',
  },
  pine: {
    ...dark,
    bg: ['#0b2a23', '#13443a'],
    soft: '#c9e5d8',
    accent: '#ffc65c',
    muted: '#5f9483',
    line: '#3c6f60',
  },
  berry: {
    ...dark,
    bg: ['#64102f', '#8c1c46'],
    soft: '#ffd9e4',
    accent: '#ffd27a',
    muted: '#d98fa6',
    line: '#b4587a',
  },
  night: {
    ...dark,
    bg: ['#100d2b', '#2a1a4c'],
    soft: '#cfc6f0',
    accent: '#ffd27a',
    muted: '#7c71b4',
    line: '#4d4282',
  },
  cream: {
    ...light,
    bg: ['#fff5e4', '#ffe4c4'],
    accent: '#a5380a',
    me: '#c2480c',
    friend: '#007d63',
    onSeries: '#fff5e6',
    muted: '#a96b55',
    line: '#e0b99a',
    bulbs: ['#e2550d', '#d08c00', '#d6336c', '#0f8a6a', '#7b2f8e'],
  },
  tangerine: {
    ...light,
    soft: '#34102c',
    bg: ['#ffa052', '#ff7f33'],
    accent: PLUM_INK,
    me: PLUM_INK,
    friend: '#0b4f40',
    onSeries: CREAM,
    muted: '#7a3414',
    line: '#8a3a10',
    bulbs: ['#fff5e6', '#8c1c46', '#ffe27a', '#0b4f40', '#5b1a6e'],
  },
} satisfies Record<string, Theme>;
