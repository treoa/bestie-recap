import { computeRecap, type RecapStats } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';
import { storyPages, type StoryPage } from './cards/pages.ts';

export interface Recap {
  me: string;
  friend: string;
  stats: RecapStats;
  cards: StoryPage[];
  /** Invented chat, marked as such on cards, file names and screens. */
  demo: boolean;
  /** False if the browser refused to save it. */
  kept?: boolean;
  /** The messages it was counted from are stored on this device. */
  messagesKept?: boolean;
  /** The link it came from includes the messages. */
  linkWhole?: boolean;
}

/** The demo uses the same core code as real chats. */
export function buildDemoRecap(): Recap {
  const chat = createSampleChat();
  const stats = computeRecap(chat.messages, { period: chat.period, timeZone: chat.timeZone });
  return { me: chat.me, friend: chat.friend, stats, cards: storyPages(stats), demo: true };
}
