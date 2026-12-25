// The only file that knows about the Telegram library. It is loaded on demand, so the demo
// never downloads or runs any of it.
//
// What it calls: auth.* and account.getPassword to sign in and out, messages.getDialogs and
// messages.getHistory to read, plus the library's own connection housekeeping. It never
// sends, marks as read, reports online status or downloads media.

import type { Message, MessageKind } from '@bestie/core';
import {
  BaseTelegramClient,
  MemoryStorage,
  MtArgumentError,
  MtUnsupportedError,
  networkMiddlewares,
  tl,
  type Message as TelegramMessage,
  type RpcCallMiddleware,
  type SentCode as TelegramSentCode,
  type User,
} from '@mtcute/web';
import {
  checkPassword,
  getHistory,
  getPasswordHint,
  iterDialogs,
  logOut,
  resendCode,
  sendCode,
  signIn,
} from '@mtcute/web/methods.js';
import { apiHash, apiId } from './config.ts';
import {
  GatewayError,
  type CodeRoute,
  type Friend,
  type Gateway,
  type PauseListeners,
  type Reading,
  type SentCode,
} from './gateway.ts';

/** The account Telegram's own login messages come from (core.telegram.org/api/auth). */
const SERVICE_NOTIFICATIONS_ID = 777000;
/** A login step that gets no answer for this long is reported, not left spinning. */
const AUTH_TIMEOUT_MS = 45_000;
const LOGOUT_TIMEOUT_MS = 12_000;
/** Longer pauses than a day are not worth waiting out with a tab open. */
const LONGEST_PAUSE_MS = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 100;
/** Chats older than the year, in a row, after which there is no point looking further. */
const OLD_CHATS_TO_STOP = 100;

type OnPause = (seconds: number, during: Reading) => void;

/**
 * Reads wait out Telegram's pauses and retry its server errors. Sign-in requests get
 * neither from us. That does not make them send-once: the library itself repeats any
 * request still unanswered when it resets a stalled connection, so a bad network can
 * deliver two codes.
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
      /^(auth|account)\./.test(context.request._)
        ? next(context)
        : wait(context, (waited) => retry(waited, next)),
  ];
}

export function createClient(onPause: OnPause): BaseTelegramClient {
  return new BaseTelegramClient({
    apiId,
    apiHash,
    // The default is IndexedDB. The session must die with the page.
    storage: new MemoryStorage(),
    // No beforeunload hook: it would tear the client down even if the user stays.
    storageOptions: { cleanup: false },
    // No update stream: we read history once and have no use for live events.
    disableUpdates: true,
    // The library logs warnings by default, and nothing about a login may be logged.
    logLevel: 0,
    // What Settings > Devices shows. The default carries the whole user agent.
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
      // The last two are documented for account.verifyEmail; mapped in case sign-in uses them.
      case 'PHONE_CODE_EMPTY':
      case 'PHONE_CODE_INVALID':
      case 'CODE_INVALID':
      case 'EMAIL_VERIFY_EXPIRED':
        return new GatewayError('code-invalid');
      case 'PHONE_CODE_EXPIRED':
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
      case 'SESSION_REVOKED':
      case 'SESSION_EXPIRED':
      case 'USER_DEACTIVATED':
      case 'USER_DEACTIVATED_BAN':
        return new GatewayError('session-lost');
      default:
        // Also sent with a number on the end.
        if (error.text.startsWith('AUTH_RESTART')) return new GatewayError('code-expired');
        return new GatewayError('unknown', { code: error.text });
    }
  }
  // Our own timeouts abort the request, which surfaces as an AbortError.
  if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
    return new GatewayError('network');
  }
  return new GatewayError('unknown');
}

/** Gives up after `ms`, and cancels the request so it cannot be sent later. */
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
  'id' | 'date' | 'isOutgoing' | 'isService' | 'action' | 'media' | 'forward' | 'text' | 'raw'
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

/** Everything core needs from a message. Null for service messages that are not calls. */
export function toMessage(message: Readable): Message | null {
  // The library has no name for a conference call, so that one is read from the raw message.
  const call =
    message.action?.type === 'call' ||
    (message.raw._ === 'messageService' &&
      message.raw.action._ === 'messageActionConferenceCall');
  if (message.isService && !call) return null;
  const base = {
    id: message.id,
    timestamp: message.date.getTime(),
    sender: message.isOutgoing ? ('me' as const) : ('friend' as const),
  };
  if (call) return { ...base, kind: 'call' };
  // A forwarded message counts, but its words are somebody else's.
  const text = message.forward ? '' : message.text;
  return { ...base, ...kindOf(message.media), ...(text ? { text } : {}) };
}

export function createGateway(client: BaseTelegramClient, pauses: PauseListeners): Gateway {
  // What a sign-in step needs from the one before. Held here, never shown or stored.
  let pending: { phone: string; hash: string; route: CodeRoute } | null = null;
  let me = '';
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

  return {
    async sendCode(phone) {
      try {
        const sent = await timed(async (abortSignal) => {
          try {
            return await sendCode(client, { phone, abortSignal });
          } catch (error) {
            // The library's one argument error here: Telegram wants a paid, official login.
            if (error instanceof MtArgumentError) {
              throw new GatewayError('unknown', { code: 'PAYMENT_REQUIRED' });
            }
            throw error;
          }
        }, AUTH_TIMEOUT_MS);
        if ('phoneCodeHash' in sent) return describe(phone, sent);
        me = sent.firstName;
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
              // How the library says the number has no account: it cannot sign up.
              if (error instanceof MtUnsupportedError) throw new GatewayError('no-account');
              throw error;
            }
          }
          // An emailed code goes in its own field, which the library's signIn does not fill.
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
        return 'signed-in';
      } catch (error) {
        if (error instanceof GatewayError && error.code === 'SESSION_PASSWORD_NEEDED') {
          return 'password';
        }
        throw error;
      }
    },

    async passwordHint() {
      // Only a convenience: a failure here must not block the password field.
      return timed(() => getPasswordHint(client), AUTH_TIMEOUT_MS).catch(() => null);
    },

    async checkPassword(password) {
      const user = await timed(
        (abortSignal) => checkPassword(client, { password, abortSignal }),
        AUTH_TIMEOUT_MS,
      );
      me = user.firstName;
    },

    myName: () => me,

    async *friends(since) {
      let batch: Friend[] = [];
      // Per listing, so that trying again lists everyone again.
      const listed = new Set<number>();
      let oldInARow = 0;
      try {
        for await (const dialog of iterDialogs(client, { archived: 'keep' })) {
          const last = dialog.lastMessage?.date.getTime();
          // Newest first after the pinned ones. A long run of old chats ends the search;
          // a single one does not, in case the order is not exactly by last message.
          if (!dialog.isPinned && last !== undefined) {
            oldInARow = last < since ? oldInARow + 1 : 0;
            if (oldInARow >= OLD_CHATS_TO_STOP) break;
          }
          const peer = dialog.peer;
          if (last === undefined || last < since || !isRealPerson(peer)) continue;
          if (listed.has(peer.id)) continue;
          listed.add(peer.id);
          peers.set(peer.id, peer.inputPeer);
          batch.push({ id: peer.id, name: peer.displayName, firstName: peer.firstName });
          if (batch.length === 20) {
            yield batch;
            batch = [];
          }
        }
      } catch (error) {
        // What was found before the failure can still be picked.
        if (batch.length > 0) yield batch;
        throw toGatewayError(error);
      }
      yield batch;
    },

    async history(friendId, cursor) {
      const peer = peers.get(friendId);
      if (!peer) throw new GatewayError('unknown', { code: 'NO_SUCH_CHAT' });
      try {
        const page = await getHistory(client, peer, {
          limit: PAGE_SIZE,
          ...(cursor ? { offset: cursor } : {}),
        });
        return {
          messages: page.flatMap((message) => toMessage(message) ?? []),
          next: page.next ?? null,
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
      pending = null;
      me = '';
      await client.destroy();
    },
  };
}

export function connect(): Gateway {
  const pauses: PauseListeners = { chats: () => {}, history: () => {} };
  const client = createClient((seconds, during) => {
    pauses[during](seconds);
  });
  return createGateway(client, pauses);
}
