import { computeRecap, type RecapStats } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';
import { storyPages, type StoryPage } from './cards/pages.ts';

export interface Recap {
  me: string;
  friend: string;
  stats: RecapStats;
  cards: StoryPage[];
  /** Invented chat: stamped on the cards, the file names and the screens. */
  demo: boolean;
  /** False when the browser would not save it. */
  kept?: boolean;
  /** The messages it was counted from are on the device. */
  messagesKept?: boolean;
  /** The link it came by carries the messages. */
  linkWhole?: boolean;
}

/** The demo goes through the same core code as a real chat will. */
export function buildDemoRecap(): Recap {
  const chat = createSampleChat();
  const stats = computeRecap(chat.messages, { period: chat.period, timeZone: chat.timeZone });
  return { me: chat.me, friend: chat.friend, stats, cards: storyPages(stats), demo: true };
}
