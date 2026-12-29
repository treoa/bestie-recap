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

describe('a login by scanned code', () => {
  /** A gateway whose phone answers when the test says so. */
  function scanning() {
    const phone = held<'password' | 'signed-in'>();
    let scan: () => void = () => {};
    const made = fake({
      scanIn: (events, signal) => {
        made.calls.push('scanIn');
        events.onCode('tg://login?token=x');
        scan = () => {
          events.onScanned();
        };
        return new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new GatewayError('network'));
          });
          void phone.promise.then(resolve);
        });
      },
    });
    return {
      ...made,
      phone,
      scan: () => {
        scan();
      },
    };
  }
  const events = { onCode: () => {}, onScanned: () => {} };
  const started = () => new Promise((resolve) => setTimeout(resolve, 0));

  it('is kept once the phone says yes', async () => {
    const { connect, phone, scan } = scanning();
    const session = new Session(connect);
    const result = session.scanIn(events);
    await started();
    expect(session.open).toBe(false);
    scan();
    expect(session.unsettled).toBe(true);
    phone.settle('signed-in');
    expect(await result).toBe('signed-in');
    expect(keptLogin()).toMatchObject({ key: 'KEY', name: 'Aida' });
  });

  it('stops waiting when we leave, and logs out in passing in case a phone had said yes', async () => {
    const never = held<undefined>();
    const { connect, calls } = scanning();
    const session = new Session(async () => {
      const gateway = await connect();
      // A connection that does not answer: leaving must not wait for it.
      gateway.logOut = () => {
        calls.push('logOut');
        return never.promise;
      };
      return gateway;
    });
    const result = session.scanIn(events);
    await started();
    expect(await session.end()).toBe('not-signed-in');
    expect(await result).toBe('stopped');
    expect(calls).toEqual(['scanIn', 'logOut']);
    never.settle(undefined);
    await started();
    expect(calls).toEqual(['scanIn', 'logOut', 'destroy']);
    expect(keptLogin()).toBeNull();
  });

  it('has nothing to log out of when no code was ever shown', async () => {
    const { connect, calls } = fake({
      scanIn: (_events, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new GatewayError('network'));
          });
        }),
    });
    const session = new Session(connect);
    const result = session.scanIn(events);
    await started();
    await session.end();
    expect(await result).toBe('stopped');
    expect(calls).toEqual(['destroy']);
  });

  it('logs out when we leave after the scan but before the answer', async () => {
    const { connect, calls, scan } = scanning();
    const session = new Session(connect);
    const result = session.scanIn(events);
    await started();
    scan();
    expect(await session.end()).toBe('logged-out');
    expect(await result).toBe('stopped');
    expect(calls).toEqual(['scanIn', 'logOut', 'destroy']);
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

  /**
   * A client with the server scripted, so that the library's own QR function runs against
   * it. `answers` are given to the calls in turn; an Error is thrown.
   */
  function scripted(answers: unknown[]) {
    const client = offline();
    const sent: string[] = [];
    vi.spyOn(client, 'call').mockImplementation((request) => {
      sent.push(request._);
      const answer = answers.shift();
      if (answer instanceof Error) return Promise.reject(answer);
      return Promise.resolve(answer as never);
    });
    vi.spyOn(client, 'notifyLoggedIn').mockResolvedValue({} as never);
    /** What the server sends unasked when the code is scanned. */
    const scan = () => {
      client.onServerUpdate.emit({
        _: 'updateShort',
        update: { _: 'updateLoginToken' },
        date: 0,
      });
    };
    return { client, sent, scan };
  }
  const token = (secondsLeft: number) => ({
    _: 'auth.loginToken',
    token: new Uint8Array([1, 2, 3]),
    expires: Math.floor(Date.now() / 1000) + secondsLeft,
  });
  const self = [{ _: 'user', id: 5, self: true, firstName: 'Aida', accessHash: null }];

  it('logs in by a scanned code, on a client that hears the scan', async () => {
    const first = offline();
    const { client, sent, scan } = scripted([
      token(30),
      { _: 'auth.loginTokenSuccess', authorization: {} },
      self,
    ]);
    const gone = vi.spyOn(first, 'destroy');
    const gateway = createGateway(first, pauses, () => client);
    const links: string[] = [];
    let scanned = false;
    const result = gateway.scanIn(
      {
        onCode: (link) => {
          links.push(link);
          setTimeout(scan, 0);
        },
        onScanned: () => {
          scanned = true;
        },
      },
      new AbortController().signal,
    );
    expect(await result).toBe('signed-in');
    expect(links).toEqual(['tg://login?token=AQID']);
    expect(scanned).toBe(true);
    expect(gone).toHaveBeenCalledOnce();
    expect(sent).toEqual(['auth.exportLoginToken', 'auth.exportLoginToken', 'users.getUsers']);
    expect(gateway.myName()).toBe('Aida');
    await client.destroy();
  });

  it('asks for the two-step password when the account has one', async () => {
    const owed = tl.RpcError.fromTl({
      _: 'mt_rpc_error',
      errorCode: 401,
      errorMessage: 'SESSION_PASSWORD_NEEDED',
    });
    const { client, scan } = scripted([token(30), owed]);
    const gateway = createGateway(offline(), pauses, () => client);
    const events = { onCode: () => setTimeout(scan, 0), onScanned: () => {} };
    expect(await gateway.scanIn(events, new AbortController().signal)).toBe('password');
    await client.destroy();
  });

  it('can be stopped even while the library is stuck somewhere it cannot be interrupted', async () => {
    const { client } = scripted([]);
    vi.spyOn(client, 'call').mockReturnValue(new Promise<never>(() => {}));
    const gateway = createGateway(offline(), pauses, () => client);
    const stop = new AbortController();
    const result = gateway.scanIn({ onCode: () => {}, onScanned: () => {} }, stop.signal);
    stop.abort();
    await expect(result).rejects.toMatchObject({ failure: 'network' });
    await client.destroy();
  });

  it('gives up at once when the clock here is wrong, instead of asking again and again', async () => {
    for (const secondsLeft of [-60, 600]) {
      const { client, sent } = scripted([token(secondsLeft)]);
      const gateway = createGateway(offline(), pauses, () => client);
      const events = { onCode: () => {}, onScanned: () => {} };
      await expect(gateway.scanIn(events, new AbortController().signal)).rejects.toMatchObject({
        failure: 'clock',
      });
      expect(sent).toEqual(['auth.exportLoginToken']);
      await client.destroy();
    }
  });

  it('hears the server only on the client made for a scan, and keeps no update state', () => {
    expect(createClient(() => {}).params.disableUpdates).toBe(true);
    const hearing = createClient(() => {}, true);
    expect(hearing.params.disableUpdates).toBe(false);
    expect(hearing.updates).toBeUndefined();
  });

  it('knows the errors that mean a key is dead', () => {
    for (const text of ['AUTH_KEY_UNREGISTERED', 'AUTH_KEY_INVALID', 'AUTH_KEY_DUPLICATED']) {
      const error = tl.RpcError.fromTl({ _: 'mt_rpc_error', errorCode: 401, errorMessage: text });
      expect(toGatewayError(error).failure).toBe('session-lost');
    }
  });
});
