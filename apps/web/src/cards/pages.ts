import { availableCards, type CardId, type RecapStats } from '@bestie/core';

/** The story opens on a cover, which is a picture and not a statistic, so core has no id for it. */
export type StoryPage = 'cover' | CardId;

export function storyPages(stats: RecapStats): StoryPage[] {
  const cards = availableCards(stats);
  return cards.length === 0 ? [] : ['cover', ...cards];
}
