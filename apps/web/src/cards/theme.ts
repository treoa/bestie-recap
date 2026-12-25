/**
 * Editorial poster: off-white paper, a thick orange frame and four poster grounds.
 * Contrast is checked in apps/web/test.
 */
export const PAPER = '#f4f0e8';
export const BLACK = '#141210';
export const ORANGE = '#f55b0a';
export const YELLOW = '#ffd23f';
export const WHITE = '#ffffff';

export interface Theme {
  /** Vertical gradient of the poster, top then bottom. */
  bg: [string, string];
  ink: string;
  /** Secondary text. */
  soft: string;
  /** Highlights. Meets 3:1 only, so never for text smaller than LARGE_TEXT. */
  accent: string;
  /** Chart colours, the same person in both on every card of one theme. */
  me: string;
  friend: string;
  /** Large labels set inside a filled series shape. */
  onMe: string;
  onFriend: string;
  /** Bars that are not the highlight. */
  muted: string;
  /** Hairlines. */
  line: string;
}

/**
 * In card units. A 1080-wide card is about 360 CSS px wide on a phone, so this is the
 * 14 pt bold at which WCAG starts to accept 3:1.
 */
export const LARGE_TEXT = 56;

export const themes = {
  paper: {
    bg: ['#f8f5ef', PAPER],
    ink: BLACK,
    soft: '#3d3833',
    accent: '#dd4c08',
    me: '#dd4c08',
    friend: BLACK,
    onMe: WHITE,
    onFriend: WHITE,
    muted: '#857e74',
    line: BLACK,
  },
  orange: {
    bg: ['#f9610d', '#ee5504'],
    ink: BLACK,
    soft: '#2b1405',
    accent: WHITE,
    me: BLACK,
    friend: WHITE,
    onMe: WHITE,
    onFriend: BLACK,
    muted: '#5a1f00',
    line: BLACK,
  },
  black: {
    bg: ['#100e0c', '#1c1916'],
    ink: PAPER,
    soft: '#cfc8bc',
    accent: '#ff6a13',
    me: '#ff6a13',
    friend: PAPER,
    onMe: BLACK,
    onFriend: BLACK,
    muted: '#7a736a',
    line: '#6a635a',
  },
  sky: {
    bg: ['#0f62b8', '#1a70c2'],
    ink: WHITE,
    soft: '#eaf5ff',
    accent: YELLOW,
    me: YELLOW,
    friend: '#0b0b0b',
    onMe: BLACK,
    onFriend: WHITE,
    muted: '#bcd9f5',
    line: WHITE,
  },
} satisfies Record<string, Theme>;
