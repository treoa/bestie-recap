import type { CardId, PerPerson, RecapStats } from './types.ts';

// The least data that makes each card worth showing.
const MIN = {
  messages: 1,
  activeMonths: 2,
  busiestDayMessages: 5,
  streakDays: 3,
  rhythmMessages: 20,
  conversations: 5,
  replySamplesEach: 3,
  emojiUses: 5,
  wordUses: 5,
  voiceMessages: 3,
  stickersAndPhotos: 3,
} as const;

const both = ({ me, friend }: PerPerson<number>): number => me + friend;

/** The cards with enough data to show, in display order. */
export function availableCards(stats: RecapStats): CardId[] {
  const { replyTime } = stats;
  // Only the top five are listed, but any five uses push this sum to five or more.
  const emojiUses = stats.topEmojis.overall.reduce((sum, { count }) => sum + count, 0);

  const cards: [CardId, boolean][] = [
    ['firstMessage', stats.total >= MIN.messages],
    ['totals', stats.total >= MIN.messages],
    ['months', stats.byMonth.filter((count) => count > 0).length >= MIN.activeMonths],
    ['busiestDay', (stats.busiestDay?.count ?? 0) >= MIN.busiestDayMessages],
    ['streak', (stats.longestStreak?.days ?? 0) >= MIN.streakDays],
    ['rhythm', stats.total >= MIN.rhythmMessages],
    ['latestNight', stats.latestNight !== null],
    ['starters', stats.conversations.total >= MIN.conversations],
    [
      'replyTime',
      (replyTime.me?.samples ?? 0) >= MIN.replySamplesEach &&
        (replyTime.friend?.samples ?? 0) >= MIN.replySamplesEach,
    ],
    ['emojis', emojiUses >= MIN.emojiUses],
    ['topWord', (stats.topWord?.count ?? 0) >= MIN.wordUses],
    ['voice', both(stats.voice.count) >= MIN.voiceMessages],
    ['media', both(stats.stickers) + both(stats.photos) >= MIN.stickersAndPhotos],
  ];
  return cards.filter(([, enough]) => enough).map(([id]) => id);
}
