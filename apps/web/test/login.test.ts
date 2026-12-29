// The login kept on the device: what is written, what leaving does and what ends it. The
// round trip is through the real library, with no connection.

import { tl } from '@mtcute/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayError, type Gateway } from '../src/telegram/gateway.ts';
import {
  UNUSED_MS,
  forgetLogin,
  keepLogin,
  keptLogin,
  unused,
} from '../src/telegram/kept-login.ts';
import { createClient, createGateway, toGatewayError } from '../src/telegram/mtcute.ts';
import { Session, endKept } from '../src/telegram/session.ts';

const stored = new Map<string, string>();
let refuses = false;

beforeEach(() => {
  stored.clear();
  refuses = false;
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => stored.get(name) ?? null,
    setItem: (name: string, value: string) => {
      if (refuses) throw new Error('full');
      stored.set(name, value);
    },
    removeItem: (name: string) => stored.delete(name),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A gateway that signs in at once and records what would reach Telegram or the library. */
function fake(over: Partial<Gateway> = {}) {
  const calls: string[] = [];
  const note = (call: string) => {
    calls.push(call);
    return Promise.resolve();
  };
  const gateway = {
    signIn: () => Promise.resolve('signed-in' as const),
    checkPassword: () => note('checkPassword'),
    exportLogin: () => Promise.resolve('KEY'),
    importLogin: () => note('importLogin'),
    checkLogin: () => note('checkLogin'),
    myName: () => 'Aida',
    logOut: () => note('logOut'),
    destroy: () => note('destroy'),
    ...over,
  } as unknown as Gateway;
  return { gateway, calls, connect: () => Promise.resolve(gateway) };
}

/** A promise and the means to settle it, for what happens while a step is under way. */
function held<T>() {
  let settle: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
}

describe('a new login', () => {
  it('is kept, and leaving then only drops the connection', async () => {
    const { connect, calls } = fake();
    const session = new Session(connect);
    await session.signIn('12345');
    expect(keptLogin()).toMatchObject({ key: 'KEY', name: 'Aida' });
    expect(session.unsettled).toBe(false);
    await session.close();
    expect(calls).toEqual(['destroy']);
    expect(keptLogin()?.key).toBe('KEY');
  });

  it('is kept after the password too', async () => {
    const { connect } = fake();
    await new Session(connect).checkPassword('open sesame');
    expect(keptLogin()?.key).toBe('KEY');
  });

  it('lasts only as long as the page when the browser refuses it', async () => {
    refuses = true;
    const { connect, calls } = fake();
    const session = new Session(connect);
    await session.signIn('12345');
    expect(session.kept).toBe(false);
    expect(session.unsettled).toBe(true);
    expect(await session.end()).toBe('logged-out');
    expect(calls).toEqual(['logOut', 'destroy']);
  });

  it('is off the device before Telegram is asked to end it', async () => {
    let atLogOut: unknown = 'not called';
    const { connect } = fake({
      logOut: () => {
        atLogOut = keptLogin();
        return Promise.reject(new GatewayError('network'));
      },
    });
    const session = new Session(connect);
    await session.signIn('12345');
    expect(await session.end()).toBe('logout-failed');
    expect(atLogOut).toBeNull();
    expect(keptLogin()).toBeNull();
  });

  it('is not kept when you leave before the answer comes', async () => {
    const answer = held<'signed-in'>();
    const { connect, calls } = fake({ signIn: () => answer.promise });
    const session = new Session(connect);
    const signing = session.signIn('12345');
    const leaving = session.end();
    answer.settle('signed-in');
    await signing;
    expect(await leaving).toBe('logged-out');
    expect(keptLogin()).toBeNull();
    expect(calls).toEqual(['logOut', 'destroy']);
  });
});

describe('a kept login', () => {
  beforeEach(() => {
    keepLogin('KEY', 'Aida');
  });

  it('is taken up without a code, and marked as used', async () => {
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    const { connect, calls } = fake();
    await new Session(connect).resume('KEY');
    expect(calls).toEqual(['importLogin', 'checkLogin']);
    expect(keptLogin()?.usedAt).toBe(Date.now());
  });

  it('stays when Telegram cannot be reached', async () => {
    const { connect, calls } = fake({
      checkLogin: () => Promise.reject(new GatewayError('network')),
    });
    const session = new Session(connect);
    await expect(session.resume('KEY')).rejects.toMatchObject({ failure: 'network' });
    await session.close();
    expect(keptLogin()?.key).toBe('KEY');
    expect(calls).toEqual(['importLogin', 'destroy']);
  });

  it('is not ended by leaving while it is being taken up', async () => {
    const taking = held<undefined>();
    const { connect, calls } = fake({ importLogin: () => taking.promise });
    const session = new Session(connect);
    const resuming = session.resume('KEY').catch(() => {});
    expect(session.kept).toBe(true);
    const leaving = session.close();
    taking.settle(undefined);
    await Promise.all([resuming, leaving]);
    expect(calls).toEqual(['destroy']);
    expect(keptLogin()?.key).toBe('KEY');
  });

  it('is not written back after a log out in another tab', async () => {
    const { connect } = fake({
      checkLogin: () => {
        forgetLogin();
        return Promise.resolve();
      },
    });
    await new Session(connect).resume('KEY');
    expect(keptLogin()).toBeNull();
  });

  it('can be ended without opening it first', async () => {
    const { connect, calls } = fake();
    forgetLogin();
    expect(await endKept(connect, 'KEY')).toBe('logged-out');
    expect(calls).toEqual(['importLogin', 'logOut', 'destroy']);
  });

  it('says so when it cannot be ended', async () => {
    const offline = () => Promise.reject(new Error('the library did not load'));
    expect(await endKept(offline, 'KEY')).toBe('logout-failed');
  });

  it('is still ended by Log out when it never got a connection', async () => {
    const { connect, calls } = fake();
    const busy = () => Promise.reject(new GatewayError('elsewhere'));
    const session = new Session(busy, connect);
    await expect(session.resume('KEY')).rejects.toMatchObject({ failure: 'elsewhere' });
    expect(session.open).toBe(true);
    forgetLogin();
    expect(await session.end()).toBe('logged-out');
    expect(calls).toEqual(['importLogin', 'logOut', 'destroy']);
  });

  it('is reported, not dropped in silence, when nothing can be loaded to end it', async () => {
    const offline = () => Promise.reject(new GatewayError('network'));
    const session = new Session(offline);
    await expect(session.resume('KEY')).rejects.toMatchObject({ failure: 'network' });
    expect(session.open).toBe(true);
    expect(await session.end()).toBe('logout-failed');
    expect(keptLogin()).toBeNull();
  });

  it('is dropped, with nothing to end, when it cannot be read', async () => {
    const { connect, calls } = fake({
      importLogin: () => Promise.reject(new GatewayError('session-lost')),
    });
    const session = new Session(connect);
    await expect(session.resume('KEY')).rejects.toMatchObject({ failure: 'session-lost' });
    expect(keptLogin()).toBeNull();
    expect(await session.end()).toBe('not-signed-in');
    expect(calls).toEqual(['destroy']);
  });

  it('no longer counts as kept once it is gone from the device', async () => {
    const { connect } = fake();
    const session = new Session(connect);
    await session.resume('KEY');
    expect(session.kept).toBe(true);
    stored.clear();
    expect(session.kept).toBe(false);
    expect(session.unsettled).toBe(true);
  });

  it('is marked as used by a count, only while it is still the one kept', async () => {
    const { connect } = fake();
    const session = new Session(connect);
    await session.resume('KEY');
    vi.useFakeTimers({ now: Date.now() + UNUSED_MS * 3 });
    session.used();
    expect(keptLogin()?.usedAt).toBe(Date.now());
    keepLogin('NEWER', 'Aida');
    const newer = keptLogin();
    vi.advanceTimersByTime(1000);
    session.used();
    expect(keptLogin()).toEqual(newer);
  });

  it('leaves a newer login alone when an old one is forgotten', () => {
    forgetLogin('OLDER');
    expect(keptLogin()?.key).toBe('KEY');
    forgetLogin('KEY');
    expect(keptLogin()).toBeNull();
  });

  it('counts as unused after a week', () => {
    const login = keptLogin();
    if (!login) throw new Error('not kept');
    expect(unused(login)).toBe(false);
    expect(unused({ ...login, usedAt: Date.now() - UNUSED_MS - 1 })).toBe(true);
  });

  it('reads as none when the text is not a login', () => {
    for (const text of ['not json', '{}', '{"key":1,"name":"A","usedAt":1}', 'null']) {
      stored.set('bestie-recap-login', text);
      expect(keptLogin()).toBeNull();
    }
  });
});

describe('the library', () => {
  const pauses = { chats: () => {}, history: () => {} };

  /** The browser build loads its cipher code by URL, which Node cannot. Nothing here needs it. */
  const offline = () => {
    const client = createClient(() => {});
    vi.spyOn(client.mt.crypto as { initialize(): Promise<void> }, 'initialize').mockResolvedValue();
    return client;
  };

  it('takes up the key another client wrote', async () => {
    const first = offline();
    await first.prepare();
    // What a sign-in leaves behind: a key for the data centre, and who we are.
    await first.mt.storage.provider.authKeys.set(2, new Uint8Array(256).fill(7));
    await first.storage.self.store({
      userId: 12345,
      isBot: false,
      isPremium: false,
      usernames: [],
    });
    const key = await createGateway(first, pauses).exportLogin();

    const second = offline();
    const gateway = createGateway(second, pauses);
    await gateway.importLogin(key);
    expect(await gateway.exportLogin()).toBe(key);
    expect(await second.mt.storage.provider.authKeys.get(2)).toEqual(new Uint8Array(256).fill(7));
    expect((await second.storage.self.fetch())?.userId).toBe(12345);
    await first.destroy();
    await second.destroy();
  });

  it('keeps the key when the cipher code does not download, and can try again', async () => {
    const client = createClient(() => {});
    const load = vi
      .spyOn(client.mt.crypto as { initialize(): Promise<void> }, 'initialize')
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValue();
    const source = offline();
    await source.prepare();
    await source.mt.storage.provider.authKeys.set(2, new Uint8Array(256).fill(7));
    const key = await source.exportSession();

    const gateway = createGateway(client, pauses);
    await expect(gateway.importLogin(key)).rejects.toMatchObject({ failure: 'network' });
    await gateway.importLogin(key);
    expect(await gateway.exportLogin()).toBe(key);
    expect(load).toHaveBeenCalledTimes(2);
    await source.destroy();
    await client.destroy();
  });

  it('treats a key it cannot read as no login', async () => {
    const client = offline();
    await expect(createGateway(client, pauses).importLogin('spoiled')).rejects.toMatchObject({
      failure: 'session-lost',
    });
    await client.destroy();
  });

  it('knows the errors that mean a key is dead', () => {
    for (const text of ['AUTH_KEY_UNREGISTERED', 'AUTH_KEY_INVALID', 'AUTH_KEY_DUPLICATED']) {
      const error = tl.RpcError.fromTl({ _: 'mt_rpc_error', errorCode: 401, errorMessage: text });
      expect(toGatewayError(error).failure).toBe('session-lost');
    }
  });
});
