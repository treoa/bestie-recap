import { plural, type Dictionary, type Plural } from './dictionary.ts';

const count = (n: number, forms: Plural) => plural('en', n, forms);

export const en: Dictionary = {
  locale: 'en-GB',
  appName: 'Bestie Recap',
  notice: 'Unofficial. Uses the Telegram API. Not affiliated with Telegram.',
  hiddenName: 'Bestie',

  intro: {
    kicker: 'New Year edition',
    tagline: 'Your year with your best friend, told in story cards you can share.',
    privacyTitle: 'Private by design',
    privacy: [
      'Your chat travels only between your browser and Telegram itself.',
      'No server of ours, no analytics, no ads.',
      'Read only: nothing is sent and nothing is marked as read.',
      'Nothing is saved on your device unless you save a card.',
    ],
    tryDemo: 'Try demo',
    makeMine: 'Make my recap',
  },
  notBuilt: {
    title: 'Login is not built yet',
    body: 'A recap of your own chat needs you to log in to your account. That part does not exist yet, so nothing here will ask for your phone number or a code.',
    warning: 'The demo shows what the finished cards will look like, using an invented chat.',
    tryDemo: 'Try demo',
    back: 'Back',
  },
  story: {
    label: 'Recap story',
    demoBadge: 'Demo · made-up chat',
    name: 'Name',
    nameHint: "Change how your friend's name appears",
    close: 'Close',
    previous: 'Previous card',
    next: 'Next card',
    share: 'Share image',
    save: 'Save image',
    showWord: 'Show the word, on screen and in the image',
    exportError: 'The image could not be created. Please try again.',
    position: (current, total) => `Card ${current} of ${total}`,
    empty: 'There are not enough messages for a recap yet.',
  },
  nameDialog: {
    title: "Your friend's name",
    real: (name) => `Show "${name}"`,
    nickname: 'Use a nickname',
    nicknameField: 'Nickname',
    nicknamePlaceholder: 'Partner in crime',
    hide: 'Hide the name',
    done: 'Done',
  },
  end: {
    title: 'That was the demo',
    lead: 'What happened to your data:',
    points: [
      'The chat was invented on your device. Both people in it are made up.',
      'No account was connected, so there is nothing to log out from.',
      'Nothing was saved in cookies or browser storage, and nothing about a chat was sent anywhere.',
      'Images you saved or shared stay wherever you put them.',
    ],
    again: 'Watch again',
    home: 'Back to start',
  },
  framed: 'Bestie Recap does not run inside other pages. Open it directly in your browser.',
  failed: 'The recap could not be built. Reload the page to try again.',

  duration: {
    seconds: (n) => `${n} sec`,
    minutes: (n) => `${n} min`,
    hours: (n) => `${n} h`,
  },

  card: {
    brand: (year) => `Bestie Recap ${year}`,
    demoStamp: 'DEMO',
    demoFooter: 'Demo with a made-up chat',
    names: (me, friend) => `${me} & ${friend}`,
    share: (name, value, percent) => `${name}: ${value} (${percent})`,
    page: (n) => `PAGE ${String(n).padStart(2, '0')}`,

    cover: {
      greeting: 'HAPPY NEW YEAR',
      words: ['BESTIE', 'RECAP'],
      thanks: 'thanks for a year of chats!!',
      alt: (year, me, friend) => `Bestie Recap ${year}: a year of messages between ${me} and ${friend}.`,
    },
    firstMessage: {
      kicker: (year) => `How ${year} began`,
      at: (time) => `at ${time}`,
      sent: (year) => `sent the first message of ${year}`,
      alt: (name, date, time, year) =>
        `How ${year} began: ${name} sent the first message on ${date} at ${time}.`,
    },
    totals: {
      kicker: 'All together',
      unit: (n) => count(n, { one: 'message', other: 'messages' }),
      between: 'between the two of you',
      alt: (messages, year, me, friend) => `${messages} in ${year}. ${me}. ${friend}.`,
    },
    months: {
      kicker: 'Month by month',
      loudest: 'was your loudest month',
      caption: 'Messages per month',
      alt: (peak, list) => `Messages per month. The loudest month was ${peak}. ${list}.`,
    },
    busiestDay: {
      kicker: 'Your biggest day',
      inOneDay: (n) => count(n, { one: 'message in one day', other: 'messages in one day' }),
      shareOfYear: (percent) => `${percent} of your whole year`,
      alt: (date, messages) => `Your biggest day was ${date}, with ${messages}.`,
    },
    streak: {
      kicker: 'Longest streak',
      inARow: (n) => count(n, { one: 'day in a row', other: 'days in a row' }),
      range: (from, to) => `${from} to ${to}`,
      lights: 'One dot for every day',
      alt: (days, from, to) => `Longest streak: ${days}, from ${from} to ${to}.`,
    },
    rhythm: {
      kicker: 'Your rhythm',
      peakHour: 'Busiest hour',
      favouriteDay: 'Busiest weekday',
      alt: (hour, weekday) =>
        `Your rhythm: the busiest hour starts at ${hour} and the busiest weekday is ${weekday}.`,
    },
    latestNight: {
      kicker: 'The latest night',
      stillTyping: 'was still typing',
      alt: (time, date, name) => `The latest night: ${name} was still typing at ${time} on ${date}.`,
    },
    starters: {
      kicker: 'Breaking the silence',
      leads: 'starts more conversations',
      tieTitle: 'Perfectly even',
      tie: 'you both start conversations',
      ofAll: (n, formatted) =>
        count(n, {
          one: `of ${formatted} conversation`,
          other: `of ${formatted} conversations`,
        }),
      rule: 'A new one begins after 6 quiet hours',
      alt: (me, friend, total) => `Who starts conversations, out of ${total}: ${me}. ${friend}.`,
    },
    replyTime: {
      kicker: 'Reply speed',
      faster: 'answers faster',
      tieTitle: 'Neck and neck',
      tie: 'you answer equally fast',
      caption: 'Typical time to answer',
      footnote: 'Median, within a conversation',
      alt: (me, meTime, friend, friendTime) =>
        `Typical time to answer: ${me}, ${meTime}. ${friend}, ${friendTime}.`,
    },
    emojis: {
      kicker: 'Your emojis',
      title: 'The ones you reach for',
      item: (emoji, n, formatted) =>
        count(n, { one: `${emoji} once`, other: `${emoji} ${formatted} times` }),
      alt: (list) => `Your top emojis: ${list}.`,
      personAlt: (name, emojis) => `${name} likes ${emojis}.`,
    },
    topWord: {
      kicker: 'Word of the year',
      secretTitle: 'Under wraps',
      secretHint: 'A secret, for now',
      said: (n, formatted) => count(n, { one: 'said once', other: `said ${formatted} times` }),
      altSecret: (said) => `Your word of the year is kept secret. It was ${said}.`,
      alt: (word, said) => `Your word of the year is "${word}", ${said}.`,
    },
    voice: {
      kicker: 'Voice notes',
      unit: (n) => count(n, { one: 'voice message', other: 'voice messages' }),
      talking: (n, formatted) =>
        count(n, { one: `${formatted} minute of talking`, other: `${formatted} minutes of talking` }),
      alt: (messages, talking, me, friend) => `${messages}, ${talking}. ${me}. ${friend}.`,
    },
    media: {
      kicker: 'Snapshots and stickers',
      photos: (n) => count(n, { one: 'photo', other: 'photos' }),
      stickers: (n) => count(n, { one: 'sticker', other: 'stickers' }),
      alt: (photos, stickers) => `You shared ${photos} and ${stickers}.`,
    },
  },
};
