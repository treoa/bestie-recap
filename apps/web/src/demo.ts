import { availableCards, computeRecap, type CardId, type RecapStats } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';

export interface Recap {
  me: string;
  friend: string;
  stats: RecapStats;
  cards: CardId[];
}

/** The demo goes through the same core code as a real chat will. */
export function buildDemoRecap(): Recap {
  const chat = createSampleChat();
  const stats = computeRecap(chat.messages, { period: chat.period, timeZone: chat.timeZone });
  return { me: chat.me, friend: chat.friend, stats, cards: availableCards(stats) };
}
