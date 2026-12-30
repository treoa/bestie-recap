import type { RecapStats } from '@bestie/core';
import type { Dictionary } from '../i18n/dictionary.ts';

export type NameMode = 'real' | 'nickname' | 'hidden';

export interface NameChoice {
  mode: NameMode;
  nickname: string;
}

/**
 * Everything a card is allowed to draw. The friend's real name is deliberately left out, so after
 * choosing a nickname or "hide" no card can leak it.
 */
export interface CardContext {
  stats: RecapStats;
  names: { me: string; friend: string };
  t: Dictionary;
  demo: boolean;
  /** Whether words from the chat are shown. Applies to the screen and the exported image. */
  showWords: boolean;
  /** Whether the quiz page shows the answers. */
  showAnswers: boolean;
  /**
   * Set when the user wants the word but it stays hidden: with the name hidden or replaced, the
   * word could be that name or a nickname for them.
   */
  wordHeld: boolean;
}

export function friendDisplayName(real: string, choice: NameChoice, t: Dictionary): string {
  // An empty nickname still means "not the real name", so use the neutral placeholder.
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
  showWords: boolean;
  showAnswers?: boolean;
}): CardContext {
  const { stats, me, friend, choice, t, demo, showWords, showAnswers = false } = input;
  const wordHeld = showWords && choice.mode !== 'real';
  return {
    stats,
    names: { me, friend: friendDisplayName(friend, choice, t) },
    t,
    demo,
    showWords: showWords && !wordHeld,
    showAnswers,
    wordHeld,
  };
}
