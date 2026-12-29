/**
 * A printed magazine: paper, black, one orange, grain over everything.
 * Contrast is checked in apps/web/test.
 */
export const PAPER = '#f5f5f5';
export const ORANGE = '#f05c0f';
export const BLACK = '#141210';
export const WHITE = '#f6f5f3';
/** Small print on the paper around the poster. */
export const GREY = '#4a453f';

export interface Theme {
  name: 'paper' | 'orange' | 'black';
  /** The poster's ground. */
  field: string;
  /** The frame around the poster. */
  edge: string;
  /** The page title, and its first letter. Set large only. */
  title: string;
  first: string;
  ink: string;
  /** Secondary text. */
  soft: string;
  /** Highlights. Where it has less than 4.5:1 it is for LARGE_TEXT and up only. */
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
    // Pure white, a shade apart from the paper white used on black: it has only 3:1 here.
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
