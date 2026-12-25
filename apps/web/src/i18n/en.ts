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
  mine: {
    cancel: 'Cancel',
    back: 'Back',
    working: 'One moment',
    notSetUp: {
      title: 'Login is not set up here',
      body: 'This copy of the site has no Telegram app keys, so it cannot log anyone in. The demo works without them.',
    },
    phone: {
      title: 'Log in to Telegram',
      lead: 'Use your own account. What you type here goes from your browser straight to Telegram.',
      country: 'Country',
      number: 'Phone number',
      target: (number) => `The code will be for ${number}`,
      send: 'Send code',
      before: [
        'Read only: nothing is sent and nothing is marked as read.',
        'Telegram puts accounts that log in through unofficial apps under observation.',
        'Telegram limits how many times a number can try to log in each day.',
      ],
    },
    code: {
      title: 'Enter the code',
      sent: {
        app: 'The code is in your Telegram app, in the chat named Telegram.',
        sms: 'Telegram sent the code by text message.',
        call: 'Telegram is calling you with the code.',
        flash_call: 'Telegram will call and hang up. The code is the last digits of that number.',
        missed_call: 'You will get a missed call. The code is the last digits of that number.',
        email: 'Telegram sent the code to your login email.',
        fragment: 'The code is in your Fragment account.',
        word: 'Telegram sent a word or phrase by text message. Type it here.',
        other: 'Telegram sent a code. Check your Telegram app and your messages.',
      },
      field: 'Code',
      submit: 'Log in',
      resend: {
        sms: 'Send it by text message instead',
        call: 'Call me with the code instead',
        other: 'Send the code another way',
      },
      resendIn: (seconds) => `Another way opens in ${seconds} s`,
      newCode: 'Send a new code',
      changeNumber: 'Change the number',
    },
    password: {
      title: 'Two-step verification',
      lead: 'Your account asks for its password too.',
      hint: (hint) => `Hint: ${hint}`,
      field: 'Password',
      show: 'Show the password',
      submit: 'Log in',
    },
    picker: {
      title: 'Who is your bestie?',
      search: 'Search by name',
      listing: 'Loading your chats',
      noMatch: 'No one by that name has messages with you from 2026.',
      noChats: 'No private chat has messages from 2026.',
      noMessages: (name) => `There are no messages with ${name} from 2026. Pick someone else.`,
    },
    reading: {
      title: (name) => `Reading your year with ${name}`,
      month: (month) => `Back to ${month}`,
      count: (n, formatted) =>
        count(n, { one: `${formatted} message so far`, other: `${formatted} messages so far` }),
      paused: (time) => `Telegram asked for a pause. Reading goes on in ${time}.`,
      slow: 'This is taking a while. Check your connection: reading goes on when it is back.',
      keepOpen: 'Keep this page open.',
      leaving: 'Logging out',
    },
    done: {
      title: 'Your recap is ready',
      read: (n, formatted, name) =>
        count(n, {
          one: `${formatted} message with ${name} was counted.`,
          other: `${formatted} messages with ${name} were counted.`,
        }),
      loggedOut: 'You are logged out. This page can no longer see your account.',
      show: 'Show my recap',
    },
    logoutFailed:
      'We could not log out. In Telegram, open Settings > Devices and end the session on "Bestie Recap (web)".',
    failure: {
      'phone-invalid': 'Telegram does not accept that number. Check the country and the digits.',
      'phone-banned': 'Telegram has blocked this number.',
      'no-account': 'This number has no Telegram account.',
      'code-invalid': 'That code is not right.',
      'code-expired': 'That code has expired.',
      'no-resend': 'Telegram has no other way to send the code. Use the one you have.',
      'password-invalid': 'That password is not right.',
      'email-setup': 'Telegram needs a login email for this account first.',
      flood: 'Too many attempts. Telegram asks you to try again later.',
      'session-lost': 'This session was ended from Telegram.',
      network: 'Telegram did not answer. Check your connection and try again.',
      unknown: 'Something went wrong. Please try again.',
    },
    errorCode: (code) => `Telegram answered with the error ${code}.`,
    floodWait: (time) => `Too many attempts. Telegram asks you to wait ${time}.`,
    stopped: {
      noAccount: {
        title: 'No account for this number',
        body: 'This site cannot create accounts. Sign up in the official Telegram app first.',
      },
      emailSetup: {
        title: 'Finish this in Telegram',
        body: 'Telegram wants a login email for your account. Set it up in the official app, then come back.',
      },
      sessionLost: {
        title: 'The session ended',
        body: 'It was closed from Telegram, so reading stopped. Nothing was kept.',
      },
      idle: {
        title: 'Stopped after 15 quiet minutes',
        body: 'We stop an idle login so it is not left open.',
      },
      loggedOut: 'You are logged out.',
      startOver: 'Back to start',
    },
    you: 'Me',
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
  endMine: {
    title: 'That was your year',
    lead: 'What happened to your data:',
    points: [
      'Your messages were counted in this browser. Their text was not kept.',
      'The login was ended as soon as the counting was done.',
      'The recap has now been cleared from this page.',
      'Nothing was saved in cookies or browser storage.',
      'Images you saved or shared stay wherever you put them.',
    ],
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
