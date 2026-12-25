// The real adapter against a stubbed connection: what goes to Telegram and what comes back
// are checked at the request level, with the library's own parsing in between.
/* eslint-disable @typescript-eslint/require-await -- stand-ins for requests are async */

import { MemoryStorage, tl, type BaseTelegramClient } from '@mtcute/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GatewayError, type Gateway, type HistoryPage } from '../src/telegram/gateway.ts';
import {
  createClient,
  createGateway,
  isRealPerson,
  middlewares,
  toMessage,
} from '../src/telegram/mtcute.ts';
import { readYear, type Progress } from '../src/telegram/read-year.ts';
import { Session } from '../src/telegram/session.ts';

afterEach(() => {
  vi.useRealTimers();
});

const rpc = (errorCode: number, errorMessage: string) =>
  tl.RpcError.fromTl({ _: 'mt_rpc_error', errorCode, errorMessage });

const rawUser = (id: number, extra: object = {}) => ({
  _: 'user',
  id,
  accessHash: 1n,
  firstName: `User${id}`,
  ...extra,
});

const sent = (type: object, extra: object = {}) => ({
  _: 'auth.sentCode',
  type,
  phoneCodeHash: 'hash',
  ...extra,
});
const inApp = { _: 'auth.sentCodeTypeApp', length: 5 };
const byEmail = { _: 'auth.sentCodeTypeEmailCode', length: 6, emailPattern: 'a***@b.c' };
const authorized = { _: 'auth.authorization', user: rawUser(1, { firstName: 'Aida' }) };

type Answer = (request: { _: string; [key: string]: unknown }) => unknown;

/** A client that answers requests from a table, and remembers what was asked. */
function stub(answers: Record<string, Answer>) {
  const calls: { _: string; [key: string]: unknown }[] = [];
  const client = {
    call: vi.fn(async (request: { _: string }) => {
      calls.push(request);
      const answer = answers[request._];
      if (!answer) throw new Error(`unexpected request ${request._}`);
      return answer(request);
    }),
    getApiCredentials: async () => ({ id: 1, hash: 'h' }),
    notifyLoggedIn: vi.fn(async (authorization: { user: unknown }) => authorization.user),
    notifyLoggedOut: vi.fn(async () => {}),
    computeSrpParams: async () => ({ _: 'inputCheckPasswordSRP' }),
    destroy: vi.fn(async () => {}),
  };
  const pauses = { listener: () => {} };
  const gateway = createGateway(client as unknown as BaseTelegramClient, pauses);
  return { gateway, client, calls };
}

const failsWith = (failure: string, detail: object = {}) =>
  expect.objectContaining({ name: 'GatewayError', failure, ...detail }) as unknown;

describe('signing in', () => {
  it('asks for a code once and says where it went', async () => {
    const { gateway, calls } = stub({
      'auth.sendCode': () =>
        sent(inApp, { nextType: { _: 'auth.codeTypeSms' }, timeout: 60 }),
    });
    expect(await gateway.sendCode('+7 700 000-00-00')).toEqual({
      route: 'app',
      next: 'sms',
      wait: 60,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ phoneNumber: '77000000000' });
  });

  it('signs in with the code and keeps the first name', async () => {
    const { gateway, calls } = stub({
      'auth.sendCode': () => sent(inApp),
      'auth.signIn': () => authorized,
    });
    await gateway.sendCode('+77000000000');
    expect(await gateway.signIn('12345')).toBe('signed-in');
    expect(gateway.myName()).toBe('Aida');
    expect(calls[1]).toMatchObject({ _: 'auth.signIn', phoneCode: '12345', phoneCodeHash: 'hash' });
  });

  it('sends an emailed code as an email verification, not a phone code', async () => {
    const { gateway, calls, client } = stub({
      'auth.sendCode': () => sent(byEmail),
      'auth.signIn': () => authorized,
    });
    await gateway.sendCode('+77000000000');
    expect(await gateway.signIn('654321')).toBe('signed-in');
    expect(calls[1]).toMatchObject({
      emailVerification: { _: 'emailVerificationCode', code: '654321' },
      phoneNumber: '77000000000',
    });
    expect(calls[1]).not.toHaveProperty('phoneCode');
    expect(client.notifyLoggedIn).toHaveBeenCalledOnce();
  });

  it('asks for the password when the account has one, then checks it', async () => {
    let tries = 0;
    const { gateway } = stub({
      'auth.sendCode': () => sent(inApp),
      'auth.signIn': () => {
        throw rpc(401, 'SESSION_PASSWORD_NEEDED');
      },
      'account.getPassword': () => ({ _: 'account.password' }),
      'auth.checkPassword': () => {
        if (tries++ === 0) throw rpc(400, 'PASSWORD_HASH_INVALID');
        return authorized;
      },
    });
    await gateway.sendCode('+77000000000');
    expect(await gateway.signIn('12345')).toBe('password');
    await expect(gateway.checkPassword('wrong')).rejects.toEqual(failsWith('password-invalid'));
    await gateway.checkPassword('right');
    expect(gateway.myName()).toBe('Aida');
  });

  it.each([
    [400, 'PHONE_CODE_INVALID', 'code-invalid'],
    [400, 'PHONE_CODE_EXPIRED', 'code-expired'],
    [500, 'AUTH_RESTART_5', 'code-expired'],
    [400, 'PHONE_NUMBER_UNOCCUPIED', 'no-account'],
  ])('reports %i %s at sign-in as %s', async (code, name, failure) => {
    const { gateway, calls } = stub({
      'auth.sendCode': () => sent(inApp),
      'auth.signIn': () => {
        throw rpc(code, name);
      },
    });
    await gateway.sendCode('+77000000000');
    await expect(gateway.signIn('12345')).rejects.toEqual(failsWith(failure));
    expect(calls).toHaveLength(2);
  });

  it('stops when the number has no account: there is no sign-up', async () => {
    const { gateway, client } = stub({
      'auth.sendCode': () => sent(inApp),
      'auth.signIn': () => ({ _: 'auth.authorizationSignUpRequired' }),
    });
    // What the real client does with that answer.
    const { MtUnsupportedError } = await import('@mtcute/web');
    client.notifyLoggedIn.mockRejectedValue(new MtUnsupportedError('Signup is no longer supported'));
    await gateway.sendCode('+77000000000');
    await expect(gateway.signIn('12345')).rejects.toEqual(failsWith('no-account'));
  });

  it.each([
    [400, 'PHONE_NUMBER_INVALID', 'phone-invalid'],
    [400, 'PHONE_NUMBER_BANNED', 'phone-banned'],
    [406, 'PHONE_NUMBER_FLOOD', 'flood'],
  ])('reports %i %s for a number as %s', async (code, name, failure) => {
    const { gateway } = stub({
      'auth.sendCode': () => {
        throw rpc(code, name);
      },
    });
    await expect(gateway.sendCode('+1')).rejects.toEqual(failsWith(failure));
  });

  it('passes on how long a flood wait is', async () => {
    const { gateway } = stub({
      'auth.sendCode': () => {
        throw rpc(420, 'FLOOD_WAIT_37');
      },
    });
    await expect(gateway.sendCode('+1')).rejects.toEqual(failsWith('flood', { seconds: 37 }));
  });

  it('shows the name of an error it has no sentence for', async () => {
    const { gateway } = stub({
      'auth.sendCode': () => {
        throw rpc(400, 'API_ID_INVALID');
      },
    });
    await expect(gateway.sendCode('+1')).rejects.toEqual(
      failsWith('unknown', { code: 'API_ID_INVALID' }),
    );
  });

  it('sends a login email setup to the official app', async () => {
    const { gateway } = stub({
      'auth.sendCode': () => sent({ _: 'auth.sentCodeTypeSetUpEmailRequired' }),
    });
    await expect(gateway.sendCode('+1')).rejects.toEqual(failsWith('email-setup'));
  });

  it('gives up on a request with no answer, and cancels it', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const client = {
      call: (_request: unknown, params: { abortSignal: AbortSignal }) => {
        signal = params.abortSignal;
        return new Promise(() => {});
      },
      getApiCredentials: async () => ({ id: 1, hash: 'h' }),
    };
    const gateway = createGateway(client as unknown as BaseTelegramClient, { listener: () => {} });
    const result = expect(gateway.sendCode('+1')).rejects.toEqual(failsWith('network'));
    await vi.advanceTimersByTimeAsync(45_000);
    await result;
    expect(signal?.aborted).toBe(true);
  });
});

describe('requests Telegram pushes back on', () => {
  /** Runs one request through the real middlewares and counts the attempts. */
  async function attempts(method: string, errors: { errorCode: number; errorMessage: string }[]) {
    vi.useFakeTimers();
    const paused: number[] = [];
    const [middleware] = middlewares((seconds) => paused.push(seconds));
    let made = 0;
    const context = {
      request: { _: method },
      manager: { teardownSignal: new AbortController().signal, _log: { warn: () => {} } },
    };
    const next = async () => {
      const error = errors[made++];
      return error ? { _: 'mt_rpc_error', ...error } : { _: 'ok' };
    };
    const result = middleware?.(context as never, next);
    await vi.advanceTimersByTimeAsync(3_600_000);
    return { made, paused, result: (await result) as { _: string } };
  }

  const flood = { errorCode: 420, errorMessage: 'FLOOD_WAIT_30' };
  const broken = { errorCode: 500, errorMessage: 'INTERNAL' };

  it.each(['auth.sendCode', 'auth.signIn', 'auth.checkPassword', 'account.getPassword'])(
    'never repeats %s by itself',
    async (method) => {
      expect((await attempts(method, [flood, flood])).made).toBe(1);
      expect((await attempts(method, [broken, broken])).made).toBe(1);
    },
  );

  it('waits out a pause while reading and says how long it is', async () => {
    const { made, paused, result } = await attempts('messages.getHistory', [flood]);
    expect({ made, paused, result }).toEqual({ made: 2, paused: [30], result: { _: 'ok' } });
  });

  it('retries a server error while reading only a few times', async () => {
    const { made } = await attempts('messages.getDialogs', Array.from({ length: 20 }, () => broken));
    expect(made).toBe(4);
  });
});

describe('the client', () => {
  it('keeps everything in memory, silent, and with no update stream', async () => {
    const client = createClient(() => {});
    expect(client.params.storage).toBeInstanceOf(MemoryStorage);
    expect(client.params.disableUpdates).toBe(true);
    expect(client.updates).toBeUndefined();
    expect(client.mt.log.mgr.level).toBe(0);
    expect(client.params.initConnectionOptions?.deviceModel).toBe('Bestie Recap (web)');
    await client.destroy();
  });
});

const at = (iso: string) => Date.parse(iso) / 1000;

const rawMessage = (id: number, userId: number, iso: string, extra: object = {}) => ({
  _: 'message',
  id,
  peerId: { _: 'peerUser', userId },
  date: at(iso),
  message: `text ${id}`,
  ...extra,
});

const rawDialog = (userId: number, topMessage: number, extra: object = {}) => ({
  _: 'dialog',
  peer: { _: 'peerUser', userId },
  topMessage,
  readInboxMaxId: 0,
  readOutboxMaxId: 0,
  unreadCount: 3,
  unreadMentionsCount: 0,
  unreadReactionsCount: 0,
  notifySettings: { _: 'peerNotifySettings' },
  ...extra,
});

describe('choosing a friend', () => {
  const people = [
    rawUser(10),
    rawUser(11, { bot: true }),
    rawUser(12, { deleted: true }),
    rawUser(13, { self: true }),
    rawUser(14, { support: true }),
    rawUser(777000, { firstName: 'Telegram' }),
    rawUser(15, { lastName: 'Long-Surname' }),
    rawUser(16),
    rawUser(17),
  ];
  const since = Date.parse('2026-01-01T00:00:00Z');

  async function list(dialogs: ReturnType<typeof rawDialog>[], dates: Record<number, string>) {
    const messages = dialogs.map((dialog) =>
      rawMessage(dialog.topMessage, dialog.peer.userId, dates[dialog.peer.userId] ?? '2026-06-01'),
    );
    let asked = 0;
    const { gateway, calls } = stub({
      'messages.getDialogs': () =>
        asked++ === 0
          ? { _: 'messages.dialogsSlice', count: 500, dialogs, messages, users: people, chats: [] }
          : { _: 'messages.dialogs', dialogs: [], messages: [], users: [], chats: [] },
    });
    const found = [];
    for await (const batch of gateway.friends(since)) found.push(...batch);
    return { found, calls };
  }

  it('lists real people only, with their saved names', async () => {
    const ids = [10, 11, 12, 13, 14, 777000, 15];
    const { found, calls } = await list(ids.map((id, i) => rawDialog(id, i + 1)), {});
    expect(found).toEqual([
      { id: 10, name: 'User10', firstName: 'User10' },
      { id: 15, name: 'User15 Long-Surname', firstName: 'User15' },
    ]);
    // Archived chats are asked for along with the rest.
    expect(calls[0]).not.toHaveProperty('folderId', 0);
  });

  it('stops asking at the first chat that was last active before the year', async () => {
    const { found, calls } = await list(
      [rawDialog(17, 1, { pinned: true }), rawDialog(10, 2), rawDialog(16, 3), rawDialog(15, 4)],
      { 17: '2024-05-05', 16: '2025-12-30' },
    );
    expect(found.map((friend) => friend.id)).toEqual([10]);
    expect(calls).toHaveLength(1);
  });

  it('reads a chat page by page and only ever reads', async () => {
    let pages = 0;
    let listed = 0;
    const { gateway, calls } = stub({
      'messages.getDialogs': () => {
        // An empty answer ends the list, as the server's does.
        const first = listed++ === 0;
        return {
          _: 'messages.dialogs',
          dialogs: first ? [rawDialog(10, 9)] : [],
          messages: first ? [rawMessage(9, 10, '2026-06-01')] : [],
          users: people,
          chats: [],
        };
      },
      'messages.getHistory': () => ({
        _: 'messages.messagesSlice',
        count: 2,
        messages: pages++ === 0 ? [rawMessage(9, 10, '2026-06-01', { out: true })] : [],
        users: people,
        chats: [],
      }),
    });
    for await (const batch of gateway.friends(since)) expect(batch).toBeDefined();
    const first = await gateway.history(10, null);
    expect(first.messages).toEqual([
      { id: 9, timestamp: Date.parse('2026-06-01'), sender: 'me', kind: 'text', text: 'text 9' },
    ]);
    expect(first.next).toEqual({ id: 9, date: at('2026-06-01') });
    expect(await gateway.history(10, first.next)).toEqual({ messages: [], next: null });
    expect(calls.at(-1)).toMatchObject({ offsetId: 9 });
    expect(new Set(calls.map((call) => call._))).toEqual(
      new Set(['messages.getDialogs', 'messages.getHistory']),
    );
  });

  it('knows who is not a person', () => {
    const person = { type: 'user', id: 5, isSelf: false, isBot: false, isDeleted: false };
    expect(isRealPerson({ ...person, isSupport: false })).toBe(true);
    expect(isRealPerson({ type: 'chat' })).toBe(false);
    for (const flag of ['isSelf', 'isBot', 'isDeleted', 'isSupport']) {
      expect(isRealPerson({ ...person, isSupport: false, [flag]: true })).toBe(false);
    }
  });
});

describe('what is kept of a message', () => {
  const message = (extra: object = {}) =>
    ({
      id: 1,
      date: new Date('2026-03-01T10:00:00Z'),
      isOutgoing: false,
      isService: false,
      action: null,
      media: null,
      forward: null,
      text: 'hello',
      ...extra,
    }) as unknown as Parameters<typeof toMessage>[0];
  const base = { id: 1, timestamp: Date.parse('2026-03-01T10:00:00Z'), sender: 'friend' };

  it.each([
    [{}, { kind: 'text', text: 'hello' }],
    [{ media: { type: 'webpage' } }, { kind: 'text', text: 'hello' }],
    [{ media: { type: 'photo' } }, { kind: 'photo', text: 'hello' }],
    [{ media: { type: 'voice', duration: 7 }, text: '' }, { kind: 'voice', durationSeconds: 7 }],
    [{ media: { type: 'video', isRound: true }, text: '' }, { kind: 'video_note' }],
    [{ media: { type: 'video', isAnimation: true }, text: '' }, { kind: 'gif' }],
    [{ media: { type: 'sticker' }, text: '' }, { kind: 'sticker' }],
    [{ media: { type: 'document' }, text: '' }, { kind: 'file' }],
    [{ media: { type: 'poll' }, text: '' }, { kind: 'other' }],
    [{ isService: true, action: { type: 'call' }, text: '' }, { kind: 'call' }],
  ])('%j', (given, kept) => {
    expect(toMessage(message(given))).toEqual({ ...base, ...kept });
  });

  it('drops other service messages', () => {
    expect(toMessage(message({ isService: true, action: { type: 'pin_message' } }))).toBeNull();
  });

  it('counts a forwarded message without its words', () => {
    expect(toMessage(message({ forward: {} }))).toEqual({ ...base, kind: 'text' });
  });
});

const options = { period: { from: '2026-01-01', to: '2027-01-01' }, timeZone: 'UTC' };

const textAt = (id: number, iso: string) => ({
  id,
  timestamp: Date.parse(iso),
  sender: 'me' as const,
  kind: 'text' as const,
});

/** Only the parts of a gateway that a test names. */
const gatewayWith = (parts: Partial<Gateway>) =>
  ({ onPause: () => {}, destroy: async () => {}, ...parts }) as Gateway;

describe('reading the year', () => {
  const pages: HistoryPage[] = [
    {
      messages: [textAt(5, '2026-09-02T12:00Z'), textAt(4, '2026-09-01T12:00Z')],
      next: { id: 4, date: 0 },
    },
    {
      messages: [textAt(3, '2026-01-01T00:10Z'), textAt(2, '2025-12-31T23:50Z')],
      next: { id: 2, date: 0 },
    },
    { messages: [textAt(1, '2025-11-01T00:00Z')], next: null },
  ];

  it('stops at the first message from before, and lets core see it', async () => {
    const history = vi.fn(
      async (_id: number, cursor: unknown) => pages[cursor ? 1 : 0] ?? { messages: [], next: null },
    );
    const seen: Progress[] = [];
    const stats = await readYear(
      gatewayWith({ history }),
      1,
      options,
      (progress) => seen.push(progress),
      new AbortController().signal,
    );
    expect(history).toHaveBeenCalledTimes(2);
    expect(stats.total).toBe(3);
    // Two conversations start in September. The January message does not count as a start:
    // it followed the one from December by 20 minutes.
    expect(stats.conversations.total).toBe(2);
    expect(seen.map(({ read, month }) => [read, month])).toEqual([
      [2, 9],
      [3, 1],
    ]);
  });

  it('cancels at once, even while a page is on its way', async () => {
    const abort = new AbortController();
    const reading = readYear(
      gatewayWith({ history: () => new Promise(() => {}) }),
      1,
      options,
      () => {},
      abort.signal,
    );
    abort.abort();
    await expect(reading).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('the session always ends', () => {
  const session = (parts: Partial<Gateway>) => {
    const logOut = vi.fn(parts.logOut ?? (async () => {}));
    const destroy = vi.fn(async () => {});
    const gateway = gatewayWith({ ...parts, logOut, destroy });
    return { session: new Session(async () => gateway), logOut, destroy };
  };

  it('logs out once after a sign-in, however often it is ended', async () => {
    const { session: live, logOut, destroy } = session({ signIn: async () => 'signed-in' });
    await live.signIn('1');
    expect(live.signedIn).toBe(true);
    expect(await Promise.all([live.end(), live.end()])).toEqual(['logged-out', 'logged-out']);
    expect([logOut.mock.calls.length, destroy.mock.calls.length]).toEqual([1, 1]);
    expect(live.signedIn).toBe(false);
  });

  it('waits for a sign-in already under way, then ends it', async () => {
    let finish = () => {};
    const { session: live, logOut } = session({
      checkPassword: () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    });
    const signing = live.checkPassword('p');
    await Promise.resolve();
    const ending = live.end();
    await Promise.resolve();
    expect(logOut).not.toHaveBeenCalled();
    finish();
    await signing;
    expect(await ending).toBe('logged-out');
  });

  it('logs out nothing when the sign-in never happened', async () => {
    const { session: live, logOut, destroy } = session({ signIn: async () => 'password' });
    await live.signIn('1');
    expect(await live.end()).toBe('not-signed-in');
    expect(logOut).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('says so when logging out fails', async () => {
    const { session: live, destroy } = session({
      signIn: async () => 'signed-in',
      logOut: async () => {
        throw new GatewayError('network');
      },
    });
    await live.signIn('1');
    expect(await live.end()).toBe('logout-failed');
    expect(destroy).toHaveBeenCalledOnce();
  });

  it('tries to log out after a sign-in that got no answer', async () => {
    const { session: live, logOut } = session({
      signIn: async () => {
        throw new GatewayError('network');
      },
      logOut: async () => {
        throw new GatewayError('session-lost');
      },
    });
    await expect(live.signIn('1')).rejects.toEqual(failsWith('network'));
    expect(await live.end()).toBe('not-signed-in');
    expect(logOut).toHaveBeenCalledOnce();
  });

  it('refuses new steps once ended', async () => {
    const { session: live } = session({});
    await live.end();
    await expect(live.sendCode('+1')).rejects.toEqual(failsWith('session-lost'));
  });
});
