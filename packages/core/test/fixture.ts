// A small chat with every expected number worked out by hand, before core was written.
// Do not regenerate these values from core's output. If a test disagrees, re-derive by hand.

import type { CardId, Message, MessageKind, RecapOptions, RecapStats, Sender } from '../src/types.ts';

export const options: RecapOptions = {
  period: { from: '2026-01-01', to: '2027-01-01' },
  timeZone: 'Asia/Almaty',
};

const m = (
  id: number,
  local: string,
  sender: Sender,
  kind: MessageKind,
  extra: { text?: string; durationSeconds?: number } = {},
): Message => ({ id, timestamp: Date.parse(`${local}+05:00`), sender, kind, ...extra });

export const messages: Message[] = [
  // Before the period: context only. None of its words or emojis may be counted.
  m(1, '2025-12-31T23:00:00', 'friend', 'text', { text: 'coffee next year 🎄' }),

  // Thu 1 Jan. 00:30 local is still 31 Dec in UTC.
  m(2, '2026-01-01T00:30:00', 'me', 'text', { text: 'Happy new year 🎉🎉' }),
  m(3, '2026-01-01T00:31:00', 'friend', 'text', { text: 'coffee coffee tomorrow? ❤️' }),
  m(4, '2026-01-01T00:33:00', 'me', 'text', { text: 'Coffee definitely ❤' }),

  // Fri 2 Jan
  m(5, '2026-01-02T10:00:00', 'friend', 'voice', { durationSeconds: 30 }),
  m(6, '2026-01-02T10:10:00', 'me', 'voice', { durationSeconds: 90 }),
  m(7, '2026-01-02T10:12:00', 'me', 'photo'),

  // Sat 3 Jan. Message 10 comes exactly 6 hours after message 9.
  m(8, '2026-01-03T16:00:00', 'me', 'sticker'),
  m(9, '2026-01-03T16:05:00', 'friend', 'sticker'),
  m(10, '2026-01-03T22:05:00', 'friend', 'text', { text: 'coffee?' }),

  // Sun 8 Mar: six messages. The link, the mention and the number are not words.
  m(11, '2026-03-08T12:00:00', 'me', 'text', { text: 'coffee 😂😂😂 https://example.com/coffee' }),
  m(12, '2026-03-08T12:00:20', 'friend', 'text', { text: '😂 @coffee_lover 12345' }),
  m(13, '2026-03-08T12:01:00', 'me', 'text', { text: '👍🏽👍🏽 👨‍👩‍👧' }),
  m(14, '2026-03-08T12:02:00', 'friend', 'video_note', { durationSeconds: 15 }),
  m(15, '2026-03-08T12:03:00', 'friend', 'gif'),
  m(16, '2026-03-08T12:05:00', 'me', 'call', { durationSeconds: 600 }),

  // Sun 10 May. 04:59:59 is night, 05:00:00 is not.
  m(17, '2026-05-10T04:59:59', 'friend', 'text', { text: 'sleepless' }),
  m(18, '2026-05-10T05:00:00', 'me', 'text', { text: 'morning' }),

  // Wed 10 to Sat 13 Jun. The © # and 7 are not emojis.
  m(19, '2026-06-10T20:00:00', 'me', 'text', { text: '🇰🇿 1️⃣ © # 7' }),
  m(20, '2026-06-11T20:00:00', 'friend', 'text', { text: 'ёлка елка ЁЛКА' }),
  m(21, '2026-06-12T20:00:00', 'me', 'photo', { text: 'sunset' }),
  m(22, '2026-06-13T20:00:00', 'friend', 'file'),

  // Tue 1 Sep
  m(23, '2026-09-01T08:00:00', 'friend', 'other'),

  // Thu 31 Dec, the last second of the period.
  m(24, '2026-12-31T23:59:59', 'me', 'text', { text: 'fireworks' }),

  // After the period: excluded completely.
  m(25, '2027-01-01T00:00:00', 'friend', 'text', { text: 'coffee coffee 🎆' }),
];

export const expected: RecapStats = {
  period: options.period,
  timeZone: 'Asia/Almaty',
  // ids 2 to 24.
  total: 23,
  // me: 2 4 6 7 8 11 13 16 18 19 21 24. friend: the other eleven.
  bySender: { me: 12, friend: 11 },
  // Jan 2-10, Mar 11-16, May 17-18, Jun 19-22, Sep 23, Dec 24.
  byMonth: [9, 0, 6, 0, 2, 4, 0, 0, 1, 0, 0, 1],
  // Tue: 23. Wed: 19. Thu: 2 3 4 20 24. Fri: 5 6 7 21. Sat: 8 9 10 22. Sun: 11-18.
  byWeekday: [0, 1, 1, 5, 4, 4, 8],
  // 00: 2 3 4. 04: 17. 05: 18. 08: 23. 10: 5 6 7. 12: 11-16. 16: 8 9. 20: 19-22. 22: 10. 23: 24.
  byHour: [3, 0, 0, 0, 1, 1, 0, 0, 1, 0, 3, 0, 6, 0, 0, 0, 2, 0, 0, 0, 4, 0, 1, 1],
  firstMessage: { timestamp: Date.parse('2026-01-01T00:30:00+05:00'), date: '2026-01-01', sender: 'me' },
  // 1 Jan: 2 3 4. 2 Jan: 5 6 7. 3 Jan: 8 9 10. 8 Mar: 11-16. 10 May: 17 18. Then one a
  // day: 19, 20, 21, 22, 23, 24. 3+3+3+6+2+6 = 23.
  activeDays: [
    { date: '2026-01-01', count: 3 },
    { date: '2026-01-02', count: 3 },
    { date: '2026-01-03', count: 3 },
    { date: '2026-03-08', count: 6 },
    { date: '2026-05-10', count: 2 },
    { date: '2026-06-10', count: 1 },
    { date: '2026-06-11', count: 1 },
    { date: '2026-06-12', count: 1 },
    { date: '2026-06-13', count: 1 },
    { date: '2026-09-01', count: 1 },
    { date: '2026-12-31', count: 1 },
  ],
  busiestDay: { date: '2026-03-08', count: 6 },
  // Runs: 1-3 Jan (3 days), 10-13 Jun (4 days), the rest single days.
  longestStreak: { days: 4, from: '2026-06-10', to: '2026-06-13' },
  // Message 2 is 90 minutes after message 1, so it continues a 2025 conversation.
  // Started by me: 8 11 19 21 24. By friend: 5 10 17 20 22 23.
  conversations: { total: 11, startedBy: { me: 5, friend: 6 } },
  replyTime: {
    // "4←3 120" means message 4 answered message 3 after 120 seconds.
    // me: 4←3 120, 6←5 600, 13←12 40, 16←15 120, 18←17 1. Sorted 1 40 120 120 600.
    me: { medianSeconds: 120, samples: 5 },
    // friend: 3←2 60, 9←8 300, 12←11 20, 14←13 60. Sorted 20 60 60 300.
    friend: { medianSeconds: 60, samples: 4 },
  },
  latestNight: {
    timestamp: Date.parse('2026-05-10T04:59:59+05:00'),
    date: '2026-05-10',
    time: '04:59',
    sender: 'friend',
  },
  // me: 😂3 🎉2 👍🏽2, then 1️⃣1 ❤️1 🇰🇿1 👨‍👩‍👧1. friend: ❤️1 😂1.
  // overall: 😂4, then ❤️2 🎉2 👍🏽2 (string order), then 1️⃣1.
  topEmojis: {
    overall: [
      { emoji: '😂', count: 4 },
      { emoji: '❤️', count: 2 },
      { emoji: '🎉', count: 2 },
      { emoji: '👍🏽', count: 2 },
      { emoji: '1️⃣', count: 1 },
    ],
    me: [
      { emoji: '😂', count: 3 },
      { emoji: '🎉', count: 2 },
      { emoji: '👍🏽', count: 2 },
      { emoji: '1️⃣', count: 1 },
      { emoji: '❤️', count: 1 },
    ],
    friend: [
      { emoji: '❤️', count: 1 },
      { emoji: '😂', count: 1 },
    ],
  },
  // Messages, not emojis. me: message 11, with three. friend: message 12. No 🤣 anywhere.
  laughs: { me: 1, friend: 1 },
  // coffee: two in message 3, one each in 4, 10 and 11. елка has three.
  // Mine are 4 and 11; the friend's are 3 (twice) and 10. 3, 4 and 10 are January, 11 March.
  topWord: {
    word: 'coffee',
    count: 5,
    bySender: { me: 2, friend: 3 },
    byMonth: [4, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // Messages 5 and 6. The round video and the call are not voice messages.
  voice: { count: { me: 1, friend: 1 }, seconds: 120 },
  // 8 and 9.
  stickers: { me: 1, friend: 1 },
  // 7 and 21.
  photos: { me: 2, friend: 0 },
  // Mine: coffee in 4 and 11, then one each of happy new year (2), definitely (4),
  // morning (18), sunset (21) and fireworks (24); ties go in string order. The friend's:
  // coffee three times, елка three times, tomorrow (3) and sleepless (17).
  words: {
    me: [
    ],
    friend: [
      { word: 'coffee', count: 3 },
      { word: 'елка', count: 3 },
    ],
  },
  // Nothing is said five times by one and never by the other.
  ownWord: { me: null, friend: null },
  // No typed laugh, and no letter three times running ("sleepless" has two of two).
  laughWord: { me: null, friend: null },
  stretches: { me: { count: 0, longest: null }, friend: { count: 0, longest: null } },
  // Every text has a small letter or no capitals at all. 3 and 10 ask something.
  shouts: { me: 0, friend: 0 },
  questions: { me: 0, friend: 2 },
  // Before 05:00: 2 and 4 are mine, 3 and 17 the friend's.
  night: { me: 2, friend: 2 },
  // Mine: 6 and 7. The friend's: 14 and 15.
  inARow: { me: 2, friend: 2 },
  // From message 23 (1 Sep 08:00) to 24 (31 Dec 23:59:59): 121 days, 15 hours and a bit.
  silence: { hours: 2919, date: '2026-12-31', brokenBy: 'me' },
};

/**
 * Thresholds: totals and firstMessage need 1 message; days need 5 active days; months
 * need 2 active months; busiestDay needs 5 messages that day; streak 3 days; rhythm 20
 * messages; latestNight any night message; starters 5 conversations; replyTime 3 samples
 * from each person; habits 20 messages and one true habit each (me: 12 messages to 11;
 * friend: replies in 60 s to my 120 s); emojis 5 uses; topWord 5 uses; voice 3 messages;
 * media 3 stickers plus photos; silence 48 quiet hours; quiz 3 things worth guessing (none
 * here reaches its minimum); versus 4 comparisons (only messages, starts and replies do);
 * words 3 words said 3 times by each; stretch a drawn out word from each.
 */
export const expectedCards: CardId[] = [
  'firstMessage',
  'totals',
  'days',
  'months',
  'busiestDay',
  'streak',
  'rhythm',
  'latestNight',
  'starters',
  'replyTime',
  'silence',
  'habits',
  'emojis',
  'topWord',
  'media',
];
