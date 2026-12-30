import type { CoverWordId, DuelId, HabitId } from '@bestie/core';
import type { ImportProblem } from '../telegram/export-file.ts';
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
    loggedInAs: (name: string) => string;
    privacy: {
      chat: string;
      chatLinked: string;
      /** In a copy of the site with no server behind it. */
      noServer: string;
      /** In one that keeps rounded totals. */
      totals: string;
      logout: string;
      saved: string;
      messages: string;
    };
    tryDemo: string;
    makeMine: string;
    myRecaps: (count: number) => string;
  };
  /** Said after a fresh count. */
  kept: {
    saved: string;
    savedWithMessages: string;
    notSaved: string;
    sent: string;
    sentDetail: string;
  };
  /** A recap from a chat export file, without logging in. */
  importFile: {
    title: string;
    lead: string;
    steps: string[];
    caveat: string;
    choose: string;
    reading: string;
    problems: Record<ImportProblem, string>;
  };
  savedList: {
    title: string;
    note: string;
    /** Shown when a saved entry is spoiled past opening. */
    broken: string;
    empty: string;
    entry: (names: string, messages: string, date: string) => string;
    remove: string;
    removeOne: (names: string) => string;
    removeAll: string;
    /** Said when some entry has a copy online. */
    online: string;
    stillOnline: string;
  };
  /** A locked copy of a recap, to open on another device. */
  other: {
    button: string;
    note: string;
    make: string;
    making: string;
    noteWithMessages: string;
    include: string;
    keepPrivate: string;
    keptOnline: string;
    without: string;
    ready: string;
    field: string;
    copy: string;
    copied: string;
    send: string;
    hint: string;
    erase: string;
    erased: string;
    eraseFailed: string;
    offline: string;
    full: string;
    refused: string;
    unkept: string;
  };
  /** A recap arriving by link. */
  opening: {
    title: string;
    working: string;
    found: (names: string, messages: string) => string;
    saves: string;
    bringsMessages: string;
    replaces: (messages: string) => string;
    pushesOut: string;
    save: string;
    once: string;
    gone: string;
    unreadable: string;
    offline: string;
    retry: string;
  };
  /** Everything between "Make my recap" and the cards. */
  mine: {
    cancel: string;
    logOut: string;
    back: string;
    working: string;
    notSetUp: { title: string; body: string };
    resuming: { title: string; as: (name: string) => string };
    phone: {
      title: string;
      lead: string;
      country: string;
      number: string;
      target: (number: string) => string;
      send: string;
      closeEarly: string;
      useFile: string;
      useScan: string;
    };
    scan: {
      title: string;
      lead: string;
      how: string;
      code: string;
      scanned: string;
      again: string;
      usePhone: string;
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
      as: (name: string) => string;
      search: string;
      frequent: string;
      all: string;
      listing: string;
      paused: (time: string) => string;
      retry: string;
      searchNotice: string;
      searchShort: string;
      searching: string;
      searchWait: (time: string) => string;
      searchAgain: string;
      searchFailed: string;
      noMatch: string;
      noChats: string;
      noMessages: (name: string) => string;
      checked: (chats: number, people: number) => string;
      joinedOnly: (people: number) => string;
      unreadable: (chats: number) => string;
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
      kept: string;
      stillIn: string;
      show: string;
      another: string;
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
    showWords: string;
    hideWords: string;
    showAnswers: string;
    wordHeld: string;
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
    points: {
      counted: string;
      countedKept: string;
      saved: string;
      kept: string;
      stillIn: string;
      fileRead: string;
      reopened: string;
      linked: string;
      notKept: string;
      sent: string;
    };
    images: string;
    /** To where the story was opened from. */
    back: { login: string; file: string; saved: string; link: string };
  };
  framed: string;
  failed: string;
  broken: string;
  reload: string;

  duration: {
    seconds: (n: string) => string;
    minutes: (n: string) => string;
    hours: (n: string) => string;
  };

  card: {
    brand: string;
    demoFooter: string;
    names: (me: string, friend: string) => string;
    share: (name: string, count: string, percent: string) => string;
    /** The tag at the foot of each page. */
    page: (n: number) => string;

    cover: {
      greeting: string;
      /** Set in giant bent lettering; `yy` is the year's last two digits. */
      title: (yy: string) => string;
      oneWord: [string, string];
      /** Romanised Japanese: the syllables set large, the word, and what it means. */
      words: Record<CoverWordId, { parts: [string, string]; name: string; meaning: string }>;
      /** The figure that earned the word, then what it counts. */
      facts: Record<CoverWordId, (value: string, count: number) => [string, string]>;
      thanks: (year: string) => [string, string];
      alt: (year: string, me: string, friend: string, word: string, meaning: string) => string;
    };
    firstMessage: {
      title: string;
      at: (time: string) => string;
      sent: (year: string) => string;
      alt: (name: string, date: string, time: string, year: string) => string;
    };
    totals: {
      title: string;
      unit: (count: number) => string;
      between: string;
      alt: (messages: string, year: string, me: string, friend: string) => string;
    };
    days: {
      title: string;
      caption: (days: number) => string;
      quiet: string;
      loud: string;
      streak: string;
      loudest: (date: string, messages: string) => string;
      alt: (days: string, date: string, messages: string) => string;
    };
    months: {
      title: string;
      caption: string;
      axis: string;
      alt: (peak: string, list: string) => string;
    };
    busiestDay: {
      inOneDay: (count: number) => string;
      shareOfYear: (percent: string) => string;
      fire: string;
      alt: (date: string, messages: string) => string;
    };
    streak: {
      title: string;
      inARow: (days: number) => string;
      range: (from: string, to: string) => string;
      saying: string;
      meaning: [string, string];
      alt: (days: string, from: string, to: string) => string;
    };
    rhythm: {
      title: string;
      peakHour: string;
      favouriteDay: string;
      alt: (hour: string, weekday: string) => string;
    };
    latestNight: {
      title: string;
      stillTyping: string;
      latest: string;
      asleep: string;
      alt: (time: string, date: string, name: string) => string;
    };
    starters: {
      title: string;
      leads: string;
      tieTitle: string;
      tie: string;
      ofAll: (count: number, formatted: string) => string;
      rule: string;
      alt: (me: string, friend: string, total: string) => string;
    };
    replyTime: {
      title: string;
      faster: string;
      tieTitle: string;
      tie: string;
      caption: string;
      footnote: string;
      alt: (me: string, meTime: string, friend: string, friendTime: string) => string;
    };
    habits: {
      title: string;
      subtitle: string;
      /** One Japanese word each, what it means, and the figure behind it. */
      items: Record<HabitId, { word: string; meaning: string; reason: (value: string) => string }>;
      footnote: string;
      alt: (me: string, friend: string) => string;
      personAlt: (name: string, word: string, meaning: string, reason: string) => string;
    };
    emojis: {
      title: string;
      subtitle: string;
      item: (emoji: string, count: number, formatted: string) => string;
      alt: (list: string) => string;
      personAlt: (name: string, emojis: string) => string;
    };
    topWord: {
      title: string;
      mostUsed: string;
      secretTitle: string;
      secretHint: string;
      said: (count: number, formatted: string) => string;
      peak: (month: string) => string;
      altSecret: (said: string) => string;
      alt: (word: string, said: string) => string;
    };
    voice: {
      title: string;
      unit: (count: number) => string;
      talking: (minutes: number, formatted: string) => string;
      alt: (messages: string, talking: string, me: string, friend: string) => string;
    };
    silence: {
      title: string;
      caption: (days: number) => string;
      broke: string;
      on: (date: string) => string;
      alt: (length: string, name: string, date: string) => string;
    };
    quiz: {
      title: string;
      caption: string;
      /** Only the comparisons the guessing page may ask about. */
      questions: Partial<Record<DuelId, string>>;
      score: (winner: string, other: string) => string;
      hint: string;
      revealed: string;
      alt: (lines: string) => string;
      altHidden: (lines: string) => string;
    };
    versus: {
      title: string;
      labels: Record<DuelId, string>;
      footnote: string;
      row: (label: string, me: string, mine: string, friend: string, theirs: string) => string;
      alt: (rows: string) => string;
    };
    words: {
      title: string;
      subtitle: string;
      secret: string;
      times: (count: string) => string;
      onlyYou: string;
      laughs: (spelling: string) => string;
      personAlt: (name: string, list: string) => string;
      alt: (me: string, friend: string) => string;
      altSecret: string;
    };
    stretch: {
      title: string;
      subtitle: string;
      secret: string;
      count: (count: number, formatted: string) => string;
      personAlt: (name: string, word: string, total: string) => string;
      alt: (me: string, friend: string) => string;
    };
    media: {
      title: string;
      photos: (count: number) => string;
      stickers: (count: number) => string;
      alt: (photos: string, stickers: string) => string;
    };
  };
}
