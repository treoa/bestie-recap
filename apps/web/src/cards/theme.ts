/** Magazine style: paper, black, one orange, and grain. Contrast is checked in apps/web/test. */
export const PAPER = '#f5f5f5';
export const ORANGE = '#f05c0f';
export const BLACK = '#141210';
export const WHITE = '#f6f5f3';
/** Small text on the paper around the poster. */
export const GREY = '#4a453f';

export interface Theme {
  name: 'paper' | 'orange' | 'black';
  /** Poster background. */
  field: string;
  /** Frame around the poster. */
  edge: string;
  /** Page title and its first letter. Large sizes only. */
  title: string;
  first: string;
  ink: string;
  /** Secondary text. */
  soft: string;
  /** Highlight colour. Where contrast is below 4.5:1, only use it at LARGE_TEXT or bigger. */
  accent: string;
  /** Chart colours. Each person keeps the same one across a theme. */
  me: string;
  friend: string;
  /** Labels inside a filled bar. */
  onMe: string;
  onFriend: string;
  /** Non-highlighted bars. */
  muted: string;
  /** Hairlines. */
  line: string;
}

/**
 * In card units. A 1080-wide card is about 360 CSS px on a phone, so this is roughly 14pt bold,
 * where WCAG allows 3:1 contrast.
 */
export const LARGE_TEXT = 56;

export const themes = {
  paper: {
    name: 'paper',
    field: PAPER,
    edge: ORANGE,
    title: BLACK,
    first: ORANGE,
    ink: BLACK,
    soft: GREY,
    accent: ORANGE,
    me: ORANGE,
    friend: BLACK,
    onMe: BLACK,
    onFriend: WHITE,
    muted: '#857e74',
    line: BLACK,
  },
  orange: {
    name: 'orange',
    field: ORANGE,
    edge: BLACK,
    // Pure white, since the off-white used on black only reaches 3:1 here.
    title: '#ffffff',
    first: BLACK,
    ink: BLACK,
    soft: '#1f0f06',
    accent: '#ffffff',
    me: BLACK,
    friend: '#ffffff',
    onMe: '#ffffff',
    onFriend: BLACK,
    muted: '#5a1f00',
    line: BLACK,
  },
  black: {
    name: 'black',
    field: BLACK,
    edge: ORANGE,
    title: WHITE,
    first: ORANGE,
    ink: WHITE,
    soft: '#cfc8bc',
    accent: ORANGE,
    me: ORANGE,
    friend: WHITE,
    onMe: BLACK,
    onFriend: BLACK,
    muted: '#7a736a',
    line: '#6a635a',
  },
} satisfies Record<string, Theme>;
