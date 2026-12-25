import type { RecapStats } from '@bestie/core';
import type { Dictionary } from '../i18n/dictionary.ts';

export type NameMode = 'real' | 'nickname' | 'hidden';

export interface NameChoice {
  mode: NameMode;
  nickname: string;
}

/**
 * Everything a card may draw. The friend's real name is deliberately not here: once a
 * nickname or "hide" is chosen, no renderer has any way to leak it.
 */
export interface CardContext {
  stats: RecapStats;
  names: { me: string; friend: string };
  t: Dictionary;
  demo: boolean;
  /** Governs the screen and the exported image alike. */
  showTopWord: boolean;
}

export function friendDisplayName(real: string, choice: NameChoice, t: Dictionary): string {
  // An empty nickname means the person did not want the real name, so fall back to
  // the neutral stand-in and never to the real one.
  const picked =
    choice.mode === 'real' ? real : choice.mode === 'nickname' ? choice.nickname : '';
  return picked.trim() || t.hiddenName;
}

export function createCardContext(input: {
  stats: RecapStats;
  me: string;
  friend: string;
  choice: NameChoice;
  t: Dictionary;
  demo: boolean;
  showTopWord: boolean;
}): CardContext {
  const { stats, me, friend, choice, t, demo, showTopWord } = input;
  return {
    stats,
    names: { me, friend: friendDisplayName(friend, choice, t) },
    t,
    demo,
    showTopWord,
  };
}
