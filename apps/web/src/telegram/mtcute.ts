// The only file that uses the Telegram library (mtcute). Loaded on demand, so the demo never
// downloads it.
//
// API calls made: auth.* (including QR login) and account.getPassword to sign in and out;
// updates.getState, which the library sends while waiting for a QR scan; users.getUsers to check a
// saved login; messages.getDialogs, messages.getHistory, contacts.getTopPeers, contacts.getContacts
// and contacts.search for reading; plus the library's own connection management. It never sends
// messages, marks anything as read, sets online status or downloads media.

import type { Message, MessageKind } from '@bestie/core';
import {
  BaseTelegramClient,
  Long,
  MemoryStorage,
  MtArgumentError,
  MtUnsupportedError,
  networkMiddlewares,
  tl,
  User,
  type Message as TelegramMessage,
  type RpcCallMiddleware,
  type SentCode as TelegramSentCode,
} from '@mtcute/web';
import {
  checkPassword,
  getHistory,
  getMe,
  getPasswordHint,
  iterDialogs,
  logOut,
  resendCode,
  sendCode,
  signIn,
  signInQr,
} from '@mtcute/web/methods.js';
import { apiHash, apiId } from './config.ts';
import {
  GatewayError,
  type CodeRoute,
  type Friend,
  type Gateway,
  type PauseListeners,
  type Reading,
  type ScanEvents,
  type SentCode,
} from './gateway.ts';

/** The account that sends Telegram's login codes (core.telegram.org/api/auth). */
const SERVICE_NOTIFICATIONS_ID = 777000;
/** If a login step gets no answer within this time, report it instead of waiting. */
const AUTH_TIMEOUT_MS = 45_000;
/**
 * QR login tokens usually last 30 seconds (core.telegram.org/api/qr-login) and the library times
 * them with the device clock. Outside these bounds the clock must be wrong: we'd request codes
 * nonstop or keep showing an expired one.
 */
const SCAN_CODE_LEFT_MS = { least: 8_000, most: 90_000 };
const LOGOUT_TIMEOUT_MS = 12_000;
/** Give up on search and ranking after this long. */
const LOOKUP_TIMEOUT_MS = 20_000;
const SEARCH_LIMIT = 20;
const FREQUENT_LIMIT = 10;
/** Don't sit through a flood wait longer than a day. */
const LONGEST_PAUSE_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 100;
/** Stop after this many consecutive chats older than the year. */
const OLD_CHATS_TO_STOP = 100;

type OnPause = (seconds: number, during: Reading) => void;

/**
 * Reads wait out flood limits and retry server errors. Contact lookups don't, because a silent
 * search box would look broken. Sign-in requests aren't retried by us, but they can still be sent
 * twice: the library resends unanswered requests when it resets a stalled connection, so a bad
 * network can deliver two codes.
 */
export function middlewares(onPause: OnPause): RpcCallMiddleware[] {
  const wait = networkMiddlewares.floodWaiter({
    maxWait: LONGEST_PAUSE_MS,
    onBeforeWait: (context, seconds) => {
      onPause(seconds, context.request._ === 'messages.getHistory' ? 'history' : 'chats');
    },
  });
  const retry = networkMiddlewares.internalErrorsHandler({ maxRetries: 3 });
  return [
    (context, next) =>
      /^(auth|account|contacts)\./.test(context.request._)
        ? next(context)
        : wait(context, (waited) => retry(waited, next)),
  ];
}

/**
 * `hearsScan`: accept updates from the server, which is how a QR scan is announced. Nothing else
 * from them is stored or read.
 */
export function createClient(onPause: OnPause, hearsScan = false): BaseTelegramClient {
  return new BaseTelegramClient({
    apiId,
    apiHash,
    // The default storage is IndexedDB, which would save every contact to disk. We only keep the
    // session string, in kept-login.ts.
    storage: new MemoryStorage(),
    // No beforeunload hook: it would close the client even if the user stays.
    storageOptions: { cleanup: false },
    // No update stream, since we only read history. `updates: false` also stops the library keeping
    // update state or catching up.
    ...(hearsScan ? { disableUpdates: false, updates: false as const } : { disableUpdates: true }),
    // The library logs warnings by default, and nothing about the login should be logged.
    logLevel: 0,
    // The name shown under Settings > Devices. The default includes the full user agent.
    initConnectionOptions: { deviceModel: 'Bestie Recap (web)', appVersion: '1.0' },
    network: { middlewares: middlewares(onPause) },
  });
}

function route(type: TelegramSentCode['type'] | TelegramSentCode['nextType']): CodeRoute {
  switch (type) {
    case 'app':
    case 'sms':
    case 'call':
    case 'flash_call':
    case 'missed_call':
    case 'email':
    case 'fragment':
      return type;
    case 'sms_word':
    case 'sms_phrase':
      return 'word';
    default:
      return 'other';
  }
}

export function toGatewayError(error: unknown): GatewayError {
  if (error instanceof GatewayError) return error;
  if (tl.RpcError.is(error)) {
    switch (error.text) {
      case 'PHONE_NUMBER_INVALID':
        return new GatewayError('phone-invalid');
      case 'PHONE_NUMBER_BANNED':
        return new GatewayError('phone-banned');
      case 'PHONE_NUMBER_UNOCCUPIED':
        return new GatewayError('no-account');
      // The last two are documented for account.verifyEmail; handled here in case sign-in returns
      // them too.
      case 'PHONE_CODE_EMPTY':
      case 'PHONE_CODE_INVALID':
      case 'CODE_INVALID':
      case 'EMAIL_VERIFY_EXPIRED':
        return new GatewayError('code-invalid');
      case 'PHONE_CODE_EXPIRED':
      case 'AUTH_TOKEN_EXPIRED':
      case 'AUTH_RESTART':
        return new GatewayError('code-expired');
      case 'SEND_CODE_UNAVAILABLE':
        return new GatewayError('no-resend');
      case 'PASSWORD_HASH_INVALID':
        return new GatewayError('password-invalid');
      case 'PHONE_NUMBER_FLOOD':
      case 'PHONE_PASSWORD_FLOOD':
        return new GatewayError('flood');
      case 'FLOOD_WAIT_%d':
        return new GatewayError('flood', {
          seconds: (error as tl.RpcError & { seconds?: number }).seconds ?? 0,
        });
      case 'AUTH_KEY_UNREGISTERED':
      case 'AUTH_KEY_INVALID':
      case 'AUTH_KEY_DUPLICATED':
      case 'SESSION_REVOKED':
      case 'SESSION_EXPIRED':
      case 'USER_DEACTIVATED':
      case 'USER_DEACTIVATED_BAN':
        return new GatewayError('session-lost');
      default:
        // Telegram also sends these with a number appended.
        if (error.text.startsWith('AUTH_RESTART')) return new GatewayError('code-expired');
        return new GatewayError('unknown', { code: error.text });
    }
  }
  // Our timeouts abort the request, which shows up as an AbortError.
  if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
    return new GatewayError('network');
  }
  return new GatewayError('unknown');
}

/** Times out after `ms` and cancels the request so it isn't sent later. */
async function timed<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      abort.abort();
      reject(new GatewayError('network'));
    }, ms);
  });
  try {
    return await Promise.race([run(abort.signal), expired]);
  } catch (error) {
    throw toGatewayError(error);
  } finally {
    clearTimeout(timer);
  }
}

type Person = Pick<User, 'id' | 'isSelf' | 'isBot' | 'isDeleted' | 'isSupport'> & { type: string };

export function isRealPerson(peer: Person | { type: 'chat' }): peer is Person {
  return (
    peer.type === 'user' &&
    'id' in peer &&
    !peer.isSelf &&
    !peer.isBot &&
    !peer.isDeleted &&
    !peer.isSupport &&
    peer.id !== SERVICE_NOTIFICATIONS_ID
  );
}

type Readable = Pick<
  TelegramMessage,
  'id' | 'date' | 'isOutgoing' | 'isService' | 'media' | 'forward' | 'text' | 'raw'
>;

function kindOf(media: Readable['media']): { kind: MessageKind; durationSeconds?: number } {
  switch (media?.type) {
    case undefined:
    case 'webpage':
      return { kind: 'text' };
    case 'photo':
      return { kind: 'photo' };
    case 'video':
      if (media.isAnimation) return { kind: 'gif' };
      return { kind: media.isRound ? 'video_note' : 'video' };
    case 'voice':
      return { kind: 'voice', durationSeconds: media.duration };
    case 'sticker':
      return { kind: 'sticker' };
    case 'audio':
    case 'document':
      return { kind: 'file' };
    default:
      return { kind: 'other' };
  }
}

/**
 * The library builds the whole media object here and throws if it can't. That should only lose
 * this message's type, not the whole year.
 */
function mediaKind(message: Readable): ReturnType<typeof kindOf> {
  try {
    return kindOf(message.media);
  } catch {
    const photo = message.raw._ === 'message' && message.raw.media?._ === 'messageMediaPhoto';
    return { kind: photo ? 'photo' : 'other' };
  }
}

/** Converts a message to core's format. Returns null for service messages other than calls. */
export function toMessage(message: Readable): Message | null {
  // Checked on the raw message: the library has no type for conference calls, and building actions
  // for other service messages can throw.
  const action = message.raw._ === 'messageService' ? message.raw.action._ : '';
  const call = action === 'messageActionPhoneCall' || action === 'messageActionConferenceCall';
  if (message.isService && !call) return null;
  const base = {
    id: message.id,
    timestamp: message.date.getTime(),
    sender: message.isOutgoing ? ('me' as const) : ('friend' as const),
  };
  if (call) return { ...base, kind: 'call' };
  // Forwarded messages count, but the text isn't the sender's. Captions on view-once media are
  // meant to disappear, so we don't read them either.
  const media = message.raw._ === 'message' ? message.raw.media : undefined;
  const once = media !== undefined && 'ttlSeconds' in media && typeof media.ttlSeconds === 'number';
  const text = message.forward || once ? '' : message.text;
  return { ...base, ...mediaKind(message), ...(text ? { text } : {}) };
}

export function createGateway(
  first: BaseTelegramClient,
  pauses: PauseListeners,
  /** QR login needs a client that receives updates, so it replaces `first`. */
  hearing?: () => BaseTelegramClient,
): Gateway {
  let client = first;
  // State carried between sign-in steps. Held in memory only.
  let pending: { phone: string; hash: string; route: CodeRoute } | null = null;
  let me = '';
  let myId = 0;
  const peers = new Map<number, tl.TypeInputPeer>();

  const describe = (phone: string, sent: TelegramSentCode): SentCode => {
    if (sent.type === 'email_required') throw new GatewayError('email-setup');
    pending = { phone, hash: sent.phoneCodeHash, route: route(sent.type) };
    return {
      route: pending.route,
      next: sent.nextType === 'none' ? null : route(sent.nextType),
      wait: sent.timeout,
    };
  };

  const waiting = () => {
    if (!pending) throw new GatewayError('unknown', { code: 'NO_CODE_REQUESTED' });
    return pending;
  };

  /** Records each person's peer for history() and returns them in the shape the UI uses. */
  const keep = (user: User): Friend => {
    peers.set(user.id, user.inputPeer);
    return {
      id: user.id,
      name: user.displayName,
      firstName: user.firstName,
      username: user.username,
    };
  };

  /** The real people among `wanted`, in the same order, without duplicates. */
  const people = (users: tl.TypeUser[], wanted: tl.TypePeer[]): Friend[] => {
    const known = new Map(users.map((user) => [user.id, user]));
    const found = new Map<number, Friend>();
    for (const peer of wanted) {
      const raw = peer._ === 'peerUser' ? known.get(peer.userId) : undefined;
      // "min" users and users without an access hash can't be read.
      if (raw?._ !== 'user' || raw.min || !raw.accessHash) continue;
      const user = new User(raw);
      if (isRealPerson(user) && !found.has(user.id)) found.set(user.id, keep(user));
    }
    return [...found.values()];
  };

  /** Contacts are fetched on the first search and cached for the session. */
  let contacts: Promise<tl.TypeUser[]> | null = null;
  const savedContacts = () => {
    contacts ??= timed(
      (abortSignal) =>
        client.call({ _: 'contacts.getContacts', hash: Long.ZERO }, { abortSignal }),
      LOOKUP_TIMEOUT_MS,
    ).then(
      (answer) => (answer._ === 'contacts.contacts' ? answer.users : []),
      (error: unknown) => {
        // Clear it so the next search fetches again.
        contacts = null;
        throw error;
      },
    );
    return contacts;
  };

  /** Some accounts have several usernames. */
  const handles = (user: User) =>
    (user.usernames ?? []).map(({ username }) => username.toLocaleLowerCase());

  /** Users in `users` whose name or @username contains `wanted`. */
  const matching = (users: tl.TypeUser[], wanted: string): tl.TypePeer[] =>
    users.flatMap((raw) => {
      if (raw._ !== 'user') return [];
      const user = new User(raw);
      const hit = [user.displayName.toLocaleLowerCase(), ...handles(user)].some((text) =>
        text.includes(wanted),
      );
      return hit ? [{ _: 'peerUser' as const, userId: raw.id }] : [];
    });

  /** contacts.search: the docs give no minimum query length, only an error for short ones. */
  const searchTelegram = async (q: string) => {
    try {
      return await timed(
        (abortSignal) =>
          client.call({ _: 'contacts.search', q, limit: SEARCH_LIMIT }, { abortSignal }),
        LOOKUP_TIMEOUT_MS,
      );
    } catch (error) {
      const code = error instanceof GatewayError ? error.code : '';
      if (code !== 'QUERY_TOO_SHORT' && code !== 'SEARCH_QUERY_EMPTY') throw error;
      return { myResults: [], results: [], users: [] };
    }
  };

  /** Telegram has asked for no searches until this time. */
  let searchBlockedUntil = 0;

  return {
    async scanIn({ onCode, onScanned }: ScanEvents, signal) {
      if (hearing && client === first) {
        client = hearing();
        await first.destroy().catch(() => {});
      }
      const stop = new AbortController();
      const abort = () => {
        stop.abort();
      };
      // Race as well as abort: the library can't be interrupted while downloading its crypto code
      // or switching data centres.
      const stopped = new Promise<never>((_resolve, reject) => {
        stop.signal.addEventListener('abort', () => {
          reject(stop.signal.reason as Error);
        });
      });
      signal.addEventListener('abort', abort);
      if (signal.aborted) abort();
      // The time limit applies to getting the first code and to finishing after a scan, not to
      // waiting for the phone.
      let timer: ReturnType<typeof setTimeout> | undefined;
      const limit = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          stop.abort(new GatewayError('network'));
        }, AUTH_TIMEOUT_MS);
      };
      limit();
      try {
        const user = await Promise.race([
          stopped,
          signInQr(client, {
            abortSignal: stop.signal,
            onQrScanned: () => {
              limit();
              onScanned();
            },
            onUrlUpdated: (link, expires) => {
              clearTimeout(timer);
              const left = expires.getTime() - Date.now();
              if (left < SCAN_CODE_LEFT_MS.least || left > SCAN_CODE_LEFT_MS.most) {
                throw new GatewayError('clock');
              }
              onCode(link);
            },
          }),
        ]);
        me = user.firstName;
        myId = user.id;
        return 'signed-in';
      } catch (error) {
        // Treat our own timeout as such, however the library reports being stopped.
        if (stop.signal.reason instanceof GatewayError) throw stop.signal.reason;
        const failure = toGatewayError(error);
        if (failure.code === 'SESSION_PASSWORD_NEEDED') return 'password';
        throw failure;
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', abort);
      }
    },

    async sendCode(phone) {
      try {
        const sent = await timed(async (abortSignal) => {
          try {
            return await sendCode(client, { phone, abortSignal });
          } catch (error) {
            // The library's only argument error here means Telegram requires a paid, official
            // login.
            if (error instanceof MtArgumentError) {
              throw new GatewayError('unknown', { code: 'PAYMENT_REQUIRED' });
            }
            throw error;
          }
        }, AUTH_TIMEOUT_MS);
        if ('phoneCodeHash' in sent) return describe(phone, sent);
        me = sent.firstName;
        myId = sent.id;
        return 'signed-in';
      } catch (error) {
        const failure = toGatewayError(error);
        if (failure.code === 'SESSION_PASSWORD_NEEDED') return 'password';
        throw failure;
      }
    },

    async resendCode() {
      const { phone, hash } = waiting();
      const sent = await timed(
        (abortSignal) => resendCode(client, { phone, phoneCodeHash: hash, abortSignal }),
        AUTH_TIMEOUT_MS,
      );
      return describe(phone, sent);
    },

    async signIn(code) {
      const { phone, hash, route: sentBy } = waiting();
      try {
        const user = await timed(async (abortSignal) => {
          if (sentBy !== 'email') {
            try {
              return await signIn(client, {
                phone,
                phoneCodeHash: hash,
                phoneCode: code,
                abortSignal,
              });
            } catch (error) {
              // The library's way of saying the number has no account (it can't sign up).
              if (error instanceof MtUnsupportedError) throw new GatewayError('no-account');
              throw error;
            }
          }
          // Email codes use a separate field that the library's signIn doesn't set.
          const authorization = await client.call(
            {
              _: 'auth.signIn',
              phoneNumber: phone.replace(/\D/g, ''),
              phoneCodeHash: hash,
              emailVerification: { _: 'emailVerificationCode', code },
            },
            { abortSignal },
          );
          if (authorization._ === 'auth.authorizationSignUpRequired') {
            throw new GatewayError('no-account');
          }
          await client.notifyLoggedIn(authorization);
          return authorization.user;
        }, AUTH_TIMEOUT_MS);
        me = 'firstName' in user ? (user.firstName ?? '') : '';
        myId = user.id;
        return 'signed-in';
      } catch (error) {
        if (error instanceof GatewayError && error.code === 'SESSION_PASSWORD_NEEDED') {
          return 'password';
        }
        throw error;
      }
    },

    async passwordHint() {
      // Optional, so a failure here shouldn't block the password step.
      return timed(() => getPasswordHint(client), AUTH_TIMEOUT_MS).catch(() => null);
    },

    async checkPassword(password) {
      const user = await timed(
        (abortSignal) => checkPassword(client, { password, abortSignal }),
        AUTH_TIMEOUT_MS,
      );
      me = user.firstName;
      myId = user.id;
    },

    exportLogin: () => client.exportSession(),

    async importLogin(key) {
      // This loads the library's crypto code, which can fail on a bad connection and says nothing
      // about the key.
      try {
        await timed(() => client.prepare(), AUTH_TIMEOUT_MS);
      } catch {
        throw new GatewayError('network');
      }
      try {
        await client.importSession(key);
      } catch {
        // An unreadable key isn't a login.
        throw new GatewayError('session-lost');
      }
    },

    async checkLogin() {
      const user = await timed(() => getMe(client), AUTH_TIMEOUT_MS);
      me = user.firstName;
      myId = user.id;
    },

    myName: () => me,
    myId: () => myId,

    async *friends(since) {
      let batch: Friend[] = [];
      // Reset for each listing, so a retry lists everyone again.
      const listed = new Set<number>();
      let checked = 0;
      let joinedOnly = 0;
      let unreadable = 0;
      const step = () => {
        const listing = { friends: batch, checked, joinedOnly, unreadable };
        batch = [];
        return listing;
      };
      try {
        let spoiled: GatewayError | null = null;
        // Main list, then archive. Each is sorted newest first, which the early stop relies on.
        for (const archived of ['exclude', 'only'] as const) {
          let oldInARow = 0;
          try {
            for await (const dialog of iterDialogs(client, { archived })) {
              checked++;
              // Count before filtering, so progress moves even through many channels.
              if (batch.length === 20 || checked % PAGE_SIZE === 0) yield step();
              // The library throws if a chat's details are missing from the response. Skip that
              // chat and keep the rest.
              try {
                const message = dialog.lastMessage;
                const last = message?.date.getTime();
                // The list is newest first after pinned chats. Stop only after several old chats in
                // a row, in case the order isn't exactly by last message.
                if (!dialog.isPinned && last !== undefined) {
                  oldInARow = last < since ? oldInARow + 1 : 0;
                  if (oldInARow >= OLD_CHATS_TO_STOP) break;
                }
                const peer = dialog.peer;
                if (last === undefined || last < since || !isRealPerson(peer)) continue;
                // Telegram creates a chat when a contact joins. Nothing was said in it, so skip it.
                if (message?.action?.type === 'contact_joined') joinedOnly++;
                else if (!listed.has(peer.id)) {
                  batch.push(keep(peer));
                  listed.add(peer.id);
                }
              } catch {
                unreadable++;
              }
            }
          } catch (error) {
            const known = toGatewayError(error);
            // Errors from Telegram or the network end the listing. A library error only ends this
            // folder, and the other is still read.
            if (known.failure !== 'unknown' || known.code) throw known;
            spoiled = known;
          }
        }
        if (spoiled) throw spoiled;
      } catch (error) {
        // People found before the failure can still be picked.
        yield step();
        throw toGatewayError(error);
      }
      yield step();
    },

    async frequent() {
      const answer = await timed(
        (abortSignal) =>
          client.call(
            {
              _: 'contacts.getTopPeers',
              correspondents: true,
              offset: 0,
              limit: FREQUENT_LIMIT,
              hash: Long.ZERO,
            },
            { abortSignal },
          ),
        LOOKUP_TIMEOUT_MS,
      );
      // The user may have the ranking turned off.
      if (answer._ !== 'contacts.topPeers') return [];
      const ranked = answer.categories.find(
        ({ category }) => category._ === 'topPeerCategoryCorrespondents',
      );
      return people(answer.users, ranked?.peers.map(({ peer }) => peer) ?? []);
    },

    async search(query) {
      const q = query.replace(/^@/, '');
      const wanted = q.toLocaleLowerCase();
      const waitLeft = Math.ceil((searchBlockedUntil - Date.now()) / 1000);
      if (waitLeft > 0) {
        // Send nothing during a flood wait. Matching cached contacts is free.
        const loaded = (await contacts?.catch(() => null)) ?? [];
        return {
          friends: people(loaded, matching(loaded, wanted)),
          problem: new GatewayError('flood', { seconds: waitLeft }),
        };
      }

      // Run both in parallel so one failing still shows the other's results. Saved contacts are
      // matched locally because Telegram's docs disagree on whether search includes them.
      const [saved, found] = await Promise.allSettled([savedContacts(), searchTelegram(q)]);
      let problem: GatewayError | null = null;
      for (const half of [saved, found]) {
        if (half.status === 'fulfilled') continue;
        const failure = toGatewayError(half.reason);
        if (failure.failure === 'session-lost') throw failure;
        if (failure.failure === 'flood') {
          searchBlockedUntil = Math.max(searchBlockedUntil, Date.now() + failure.seconds * 1000);
        }
        // A flood wait is the most useful thing to report.
        if (!problem || failure.seconds > problem.seconds) problem = failure;
      }

      const mine = saved.status === 'fulfilled' ? saved.value : [];
      const theirs =
        found.status === 'fulfilled' ? found.value : { myResults: [], results: [], users: [] };
      // `results` covers all of Telegram, so it includes strangers. Only an exact @username lets
      // one in.
      const exact = new Set(
        query.startsWith('@')
          ? theirs.users.flatMap((user) =>
              user._ === 'user' && handles(new User(user)).includes(wanted) ? [user.id] : [],
            )
          : [],
      );
      const named = theirs.results.filter((p) => p._ === 'peerUser' && exact.has(p.userId));
      return {
        // Put contacts last, so their names take precedence.
        friends: people(
          [...theirs.users, ...mine],
          [...matching(mine, wanted), ...theirs.myResults, ...named],
        ),
        problem,
      };
    },

    async history(friendId, cursor) {
      const peer = peers.get(friendId);
      if (!peer) throw new GatewayError('unknown', { code: 'NO_SUCH_CHAT' });
      try {
        const page = await getHistory(client, peer, {
          limit: PAGE_SIZE,
          // Page by id only. Adding a date means "sent before", which would skip the rest of an
          // album or messages sent in the same second.
          ...(cursor ? { offset: { id: cursor.id, date: 0 } } : {}),
        });
        return {
          messages: page.flatMap((message) => toMessage(message) ?? []),
          next: page.next ?? null,
          ...(page.some((message) => message.ttlPeriod !== null) ? { temporary: true } : {}),
        };
      } catch (error) {
        throw toGatewayError(error);
      }
    },

    onPause(during, listener) {
      pauses[during] = listener;
    },

    async logOut() {
      await timed(() => logOut(client), LOGOUT_TIMEOUT_MS);
    },

    async destroy() {
      peers.clear();
      contacts = null;
      pending = null;
      me = '';
      myId = 0;
      await client.destroy();
    },
  };
}

export function connect(): Gateway {
  const pauses: PauseListeners = { chats: () => {}, history: () => {} };
  const onPause: OnPause = (seconds, during) => {
    pauses[during](seconds);
  };
  return createGateway(createClient(onPause), pauses, () => createClient(onPause, true));
}
