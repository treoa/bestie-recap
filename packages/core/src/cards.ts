import { QUIZ_QUESTIONS, duels, habits, quiz } from './traits.ts';
import type { CardId, PerPerson, RecapStats } from './types.ts';

// Minimum data needed before each card is shown.
export const MIN = {
  messages: 1,
  activeMonths: 2,
  activeDays: 5,
  busiestDayMessages: 5,
  streakDays: 3,
  rhythmMessages: 20,
  conversations: 5,
  replySamplesEach: 3,
  emojiUses: 5,
  wordUses: 5,
  voiceMessages: 3,
  stickersAndPhotos: 3,
  silenceHours: 48,
  duels: 4,
  /** Each person needs this many words said at least this often before we compare their lists. */
  listedWords: 3,
  listedUses: 3,
} as const;

const both = ({ me, friend }: PerPerson<number>): number => me + friend;

/** Returns the cards that have enough data, in display order. */
export function availableCards(stats: RecapStats): CardId[] {
  const { replyTime } = stats;
  // topEmojis only holds the top five, which is still enough to tell whether there were five uses.
  const emojiUses = stats.topEmojis.overall.reduce((sum, { count }) => sum + count, 0);

  const cards: [CardId, boolean][] = [
    ['firstMessage', stats.total >= MIN.messages],
    ['totals', stats.total >= MIN.messages],
    ['days', stats.activeDays.length >= MIN.activeDays],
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
    ['silence', (stats.silence?.hours ?? 0) >= MIN.silenceHours],
    // The quiz comes before the page that shows the answers.
    ['quiz', quiz(stats).length >= QUIZ_QUESTIONS],
    ['versus', duels(stats).length >= MIN.duels],
    ['habits', habits(stats) !== null],
    ['emojis', emojiUses >= MIN.emojiUses],
    ['topWord', (stats.topWord?.count ?? 0) >= MIN.wordUses],
    [
      'words',
      [stats.words.me, stats.words.friend].every(
        (list) => list.filter(({ count }) => count >= MIN.listedUses).length >= MIN.listedWords,
      ),
    ],
    ['stretch', stats.stretches.me.longest !== null && stats.stretches.friend.longest !== null],
    ['voice', both(stats.voice.count) >= MIN.voiceMessages],
    ['media', both(stats.stickers) + both(stats.photos) >= MIN.stickersAndPhotos],
  ];
  return cards.filter(([, enough]) => enough).map(([id]) => id);
}
