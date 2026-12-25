import type { CodeRoute, Failure } from '../telegram/gateway.ts';

// The shape every language has to fill. Sentences with a name or a number are functions,
// not templates, so a language can reorder words or avoid gendered verb forms.
//
// Where a function takes a `count`, it returns only the noun phrase that goes beside the
// already formatted number, so cards can set the number in large type.

/** One entry per CLDR category the language uses. "other" is the fallback. */
export type Plural = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

export function plural(locale: string, count: number, forms: Plural): string {
  return forms[new Intl.PluralRules(locale).select(count)] ?? forms.other;
}

export interface Dictionary {
  /** BCP 47 tag, drives numbers and dates. */
  locale: string;
  appName: string;
  notice: string;
  /** Stands in for the friend's name when it is hidden. */
  hiddenName: string;

  intro: {
    kicker: string;
    tagline: string;
    privacyTitle: string;
    privacy: string[];
    tryDemo: string;
    makeMine: string;
  };
  /** Everything between "Make my recap" and the cards. */
  mine: {
    cancel: string;
    back: string;
    working: string;
    notSetUp: { title: string; body: string };
    phone: {
      title: string;
      lead: string;
      country: string;
      number: string;
      target: (number: string) => string;
      send: string;
      before: string[];
    };
    code: {
      title: string;
      sent: Record<CodeRoute, string>;
      field: string;
      submit: string;
      resend: Partial<Record<CodeRoute, string>> & { other: string };
      resendIn: (seconds: string) => string;
      newCode: string;
      changeNumber: string;
    };
    password: {
      title: string;
      lead: string;
      hint: (hint: string) => string;
      field: string;
      show: string;
      submit: string;
    };
    picker: {
      title: string;
      search: string;
      listing: string;
      paused: (time: string) => string;
      retry: string;
      noMatch: string;
      noChats: string;
      noMessages: (name: string) => string;
    };
    reading: {
      title: (name: string) => string;
      month: (month: string) => string;
      /** The whole sentence, since the noun follows the number. */
      count: (count: number, formatted: string) => string;
      paused: (time: string) => string;
      slow: string;
      keepOpen: string;
      leaving: string;
    };
    done: {
      title: string;
      read: (count: number, formatted: string, name: string) => string;
      loggedOut: string;
      show: string;
    };
    /** Shown whenever we could not end the session ourselves. */
    loggingOut: string;
    logoutFailed: string;
    failure: Record<Failure, string>;
    errorCode: (code: string) => string;
    floodWait: (time: string) => string;
    stopped: {
      noAccount: { title: string; body: string };
      emailSetup: { title: string; body: string };
      sessionLost: { title: string; body: string };
      idle: { title: string; body: string };
      loggedOut: string;
      startOver: string;
    };
    /** When the saved contact has no name to show. */
    you: string;
  };
  story: {
    label: string;
    demoBadge: string;
    name: string;
    nameHint: string;
    close: string;
    previous: string;
    next: string;
    share: string;
    save: string;
    showWord: string;
    exportError: string;
    position: (current: number, total: number) => string;
    empty: string;
  };
  nameDialog: {
    title: string;
    real: (name: string) => string;
    nickname: string;
    nicknameField: string;
    nicknamePlaceholder: string;
    hide: string;
    done: string;
  };
  end: {
    title: string;
    lead: string;
    points: string[];
    again: string;
    home: string;
  };
  /** The last screen after a recap of a real chat. */
  endMine: {
    title: string;
    lead: string;
    points: string[];
  };
  framed: string;
  failed: string;

  duration: {
    seconds: (n: string) => string;
    minutes: (n: string) => string;
    hours: (n: string) => string;
  };

  card: {
    brand: (year: string) => string;
    demoStamp: string;
    demoFooter: string;
    names: (me: string, friend: string) => string;
    share: (name: string, count: string, percent: string) => string;
    /** The tag at the foot of each page. */
    page: (n: number) => string;

    cover: {
      greeting: string;
      /** The first and last of the three giant rows; the year goes between them. */
      words: [string, string];
      thanks: string;
      alt: (year: string, me: string, friend: string) => string;
    };
    firstMessage: {
      kicker: (year: string) => string;
      at: (time: string) => string;
      sent: (year: string) => string;
      alt: (name: string, date: string, time: string, year: string) => string;
    };
    totals: {
      kicker: string;
      unit: (count: number) => string;
      between: string;
      alt: (messages: string, year: string, me: string, friend: string) => string;
    };
    months: {
      kicker: string;
      loudest: string;
      caption: string;
      alt: (peak: string, list: string) => string;
    };
    busiestDay: {
      kicker: string;
      inOneDay: (count: number) => string;
      shareOfYear: (percent: string) => string;
      alt: (date: string, messages: string) => string;
    };
    streak: {
      kicker: string;
      inARow: (days: number) => string;
      range: (from: string, to: string) => string;
      lights: string;
      alt: (days: string, from: string, to: string) => string;
    };
    rhythm: {
      kicker: string;
      peakHour: string;
      favouriteDay: string;
      alt: (hour: string, weekday: string) => string;
    };
    latestNight: {
      kicker: string;
      stillTyping: string;
      alt: (time: string, date: string, name: string) => string;
    };
    starters: {
      kicker: string;
      leads: string;
      tieTitle: string;
      tie: string;
      ofAll: (count: number, formatted: string) => string;
      rule: string;
      alt: (me: string, friend: string, total: string) => string;
    };
    replyTime: {
      kicker: string;
      faster: string;
      tieTitle: string;
      tie: string;
      caption: string;
      footnote: string;
      alt: (me: string, meTime: string, friend: string, friendTime: string) => string;
    };
    emojis: {
      kicker: string;
      title: string;
      item: (emoji: string, count: number, formatted: string) => string;
      alt: (list: string) => string;
      personAlt: (name: string, emojis: string) => string;
    };
    topWord: {
      kicker: string;
      secretTitle: string;
      secretHint: string;
      said: (count: number, formatted: string) => string;
      altSecret: (said: string) => string;
      alt: (word: string, said: string) => string;
    };
    voice: {
      kicker: string;
      unit: (count: number) => string;
      talking: (minutes: number, formatted: string) => string;
      alt: (messages: string, talking: string, me: string, friend: string) => string;
    };
    media: {
      kicker: string;
      photos: (count: number) => string;
      stickers: (count: number) => string;
      alt: (photos: string, stickers: string) => string;
    };
  };
}
