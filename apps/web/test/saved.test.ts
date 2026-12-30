import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildDemoRecap } from '../src/demo.ts';
import type * as Store from '../src/saved.ts';
import {
  forget,
  forgetAll,
  forgetWholeLinks,
  keep,
  listSaved,
  savedCopy,
  savedFor,
  setOnline,
  toRecap,
} from '../src/saved.ts';

const demo = buildDemoRecap();
const chat = (friend: string) => ({ ...demo, friend, demo: false });

let stored = new Map<string, string>();

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  });
});

describe('a recap saved by an earlier build', () => {
  const KEY = 'bestie-recap';
  const ASIDE = 'bestie-recap-old';
  // Only a build that keeps messages has something to count it from again.
  let kept: typeof Store;

  beforeEach(async () => {
    vi.stubEnv('VITE_KEEP_MESSAGES', '1');
    vi.resetModules();
    kept = await import('../src/saved.ts');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  /** The stored text as a build with one figure fewer would have left it. */
  const age = () => {
    kept.keep(chat('Dana'), 5);
    const text = JSON.parse(stored.get(KEY) ?? '') as {
      recaps: { stats: Record<string, unknown> }[];
    };
    delete text.recaps[0]?.stats['questions'];
    stored.set(KEY, JSON.stringify(text));
  };
  const counted = () => Promise.resolve(demo.stats);

  it('is counted again from its messages', async () => {
    age();
    const count = vi.fn(counted);
    // Listed first, as the first paint does.
    expect(kept.listSaved()).toEqual([]);
    expect(await kept.recountSaved(count)).toBe(true);
    expect(count).toHaveBeenCalledWith('Dana', demo.stats.firstMessage?.timestamp ?? null);
    expect(kept.listSaved()).toMatchObject([{ friend: 'Dana', savedAt: 5, stats: demo.stats }]);
    expect(stored.has(ASIDE)).toBe(false);
  });

  it('goes when there are no messages to count it from', async () => {
    age();
    expect(await kept.recountSaved(() => Promise.resolve('none'))).toBe(false);
    expect(kept.listSaved()).toEqual([]);
    expect(stored.has(ASIDE)).toBe(false);
  });

  it('waits for the next visit when the messages could not be read', async () => {
    age();
    expect(await kept.recountSaved(() => Promise.resolve('failed'))).toBe(false);
    expect(await kept.recountSaved(counted)).toBe(true);
    expect(kept.listSaved()).toHaveLength(1);
  });

  it('stays deleted when everything is deleted while it is counted', async () => {
    age();
    await kept.recountSaved(() => {
      kept.forgetAll();
      return counted();
    });
    expect(kept.listSaved()).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('gives way to a newer count of the same chat', async () => {
    age();
    await kept.recountSaved(() => {
      kept.keep(chat('Dana'), 9);
      return counted();
    });
    expect(kept.listSaved()).toMatchObject([{ savedAt: 9 }]);
    expect(stored.has(ASIDE)).toBe(false);
  });

  it('does not come back once the chat was counted again, or deleted', async () => {
    age();
    await kept.recountSaved(() => Promise.resolve('failed'));
    kept.keep(chat('Dana'), 9);
    const [fresh] = kept.listSaved();
    if (fresh) kept.forget(fresh);
    expect(await kept.recountSaved(counted)).toBe(false);
    expect(kept.listSaved()).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('keeps the messages it waits for, and leaves a newer build’s alone', async () => {
    const forgetMessages = vi.fn(() => Promise.resolve());
    vi.resetModules();
    vi.doMock('../src/messages.ts', () => ({
      keepsMessages: true,
      forgetMessages,
      forgetAllMessages: () => Promise.resolve(),
    }));
    kept = await import('../src/saved.ts');
    age();
    await kept.recountSaved(() => Promise.resolve('failed'));
    const [gone] = forgetMessages.mock.lastCall as unknown as [(chat: unknown) => boolean];
    const first = demo.stats.firstMessage?.timestamp ?? null;
    expect(gone({ name: 'Dana', first })).toBe(false);
    expect(gone({ name: 'Timur', first })).toBe(true);

    forgetMessages.mockClear();
    stored.set(KEY, JSON.stringify({ version: 999, recaps: [{ other: true }] }));
    await kept.recountSaved(counted);
    expect(forgetMessages).not.toHaveBeenCalled();
    vi.doUnmock('../src/messages.ts');
  });

  it('survives a spoiled entry beside it', async () => {
    age();
    const text = JSON.parse(stored.get(KEY) ?? '') as { recaps: unknown[] };
    text.recaps.unshift(null, 'nonsense');
    stored.set(KEY, JSON.stringify(text));
    expect(await kept.recountSaved(counted)).toBe(true);
    expect(kept.listSaved()).toHaveLength(1);
  });

  it('leaves a current recap, and a newer build’s, as they are', async () => {
    const count = vi.fn(counted);
    kept.keep(chat('Dana'));
    await kept.recountSaved(count);
    stored.set(KEY, JSON.stringify({ version: 999, recaps: [{ other: true }] }));
    await kept.recountSaved(count);
    expect(count).not.toHaveBeenCalled();
    expect(stored.get(KEY)).toContain('999');
  });
});

describe('a build that keeps no messages', () => {
  it('drops a recap it cannot show, and sets nothing aside', () => {
    stored.set('bestie-recap', JSON.stringify({ version: 1, recaps: [{ friend: 'Dana' }] }));
    expect(listSaved()).toEqual([]);
    expect(stored.size).toBe(0);
  });
});

describe('links that open a whole chat', () => {
  it('lose their key with the login and can still delete, and the others are not touched', () => {
    keep(chat('Dana'), 1);
    keep(chat('Timur'), 2);
    const [timur, dana] = listSaved();
    if (!timur || !dana) throw new Error('two expected');
    setOnline(dana, { link: 'r=whole', of: 1, whole: true, erase: 'd=whole' });
    setOnline(timur, { link: 'r=recap', of: 2 });
    forgetWholeLinks();
    expect(listSaved().map(({ friend, online }) => [friend, online?.link])).toEqual([
      ['Timur', 'r=recap'],
      ['Dana', 'd=whole'],
    ]);
    expect(stored.get('bestie-recap')).not.toContain('r=whole');
  });
});

describe('recaps kept on the device', () => {
  it('come back as they went in, newest first', () => {
    keep(chat('Dana'), 1);
    keep(chat('Timur'), 2);
    expect(listSaved().map(({ friend }) => friend)).toEqual(['Timur', 'Dana']);
    const [latest] = listSaved();
    expect(latest && toRecap(latest)).toEqual(chat('Timur'));
  });

  it('hold one entry for each chat', () => {
    keep(chat('Dana'), 1);
    keep(chat('Dana'), 2);
    expect(listSaved().map(({ savedAt }) => savedAt)).toEqual([2]);
  });

  it('hold no message of the chat', () => {
    keep(chat('Dana'), 1);
    const text = [...stored.values()].join('');
    expect(text).not.toContain('coffee after class?');
    expect(text).not.toContain('five minutes, promise');
  });

  it('can be deleted one by one or all at once', () => {
    keep(chat('Dana'), 1);
    keep(chat('Timur'), 2);
    const [latest] = listSaved();
    if (latest) forget(latest);
    expect(listSaved().map(({ friend }) => friend)).toEqual(['Dana']);
    forgetAll();
    expect(stored.size).toBe(0);
  });

  it('drop what is spoiled or from before a figure existed', () => {
    stored.set('bestie-recap', 'not json');
    expect(listSaved()).toEqual([]);
    const old: Record<string, unknown> = { ...demo.stats };
    delete old['silence'];
    stored.set(
      'bestie-recap',
      JSON.stringify({ version: 1, recaps: [{ savedAt: 1, me: 'a', friend: 'b', stats: old }] }),
    );
    expect(listSaved()).toEqual([]);
  });

  it('do not leave behind what they can no longer show', () => {
    const old = { savedAt: 1, me: 'a', friend: 'b', stats: demo.stats };
    // An earlier version could hold whole sentences among the words.
    stored.set('bestie-recap', JSON.stringify({ version: 1, recaps: [old] }));
    expect(listSaved()).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it('leave alone what a newer copy of the app saved', () => {
    const newer = JSON.stringify({ version: 99, recaps: [{}] });
    stored.set('bestie-recap', newer);
    expect(listSaved()).toEqual([]);
    expect(stored.get('bestie-recap')).toBe(newer);
  });

  it('keep the good entries beside a spoiled one', () => {
    keep(chat('Dana'), 1);
    const kept = JSON.parse(stored.get('bestie-recap') ?? '') as { recaps: object[] };
    kept.recaps.push(
      { savedAt: 2, me: 'a', friend: 'b', stats: null },
      { ...kept.recaps[0], savedAt: 1e20 },
      { ...kept.recaps[0], stats: { ...demo.stats, activeDays: null } },
    );
    stored.set('bestie-recap', JSON.stringify(kept));
    expect(listSaved().map(({ friend }) => friend)).toEqual(['Dana']);
    expect(stored.get('bestie-recap')).not.toContain('"friend":"b"');
  });

  it('report a browser that will not store', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
    });
    expect(keep(chat('Dana'))).toBe(false);
  });
});

describe('the copy a saved recap has online', () => {
  const online = { link: 'r=abc.def', of: 1 };

  it('is noted on that chat alone, and forgotten when told', () => {
    keep(chat('Dana'), 1);
    keep(chat('Timur'), 2);
    const entry = savedFor(chat('Dana'));
    expect(entry && setOnline(entry, online)).toBe(true);
    expect(savedFor(chat('Dana'))?.online).toEqual(online);
    expect(savedFor(chat('Timur'))?.online).toBeUndefined();

    if (entry) setOnline(entry, undefined);
    expect(savedFor(chat('Dana'))).not.toHaveProperty('online');
  });

  it('stays known when the chat is counted again, as a copy of the earlier count', () => {
    keep(chat('Dana'), 1);
    const entry = savedFor(chat('Dana'));
    if (entry) setOnline(entry, online);
    keep(chat('Dana'), 9);
    const [again] = listSaved();
    expect(again?.savedAt).toBe(9);
    expect(again?.online).toEqual(online);
  });
});

describe('beside a newer copy of the app', () => {
  it('writes nothing over what that one saved', () => {
    const theirs = JSON.stringify({ version: 99, recaps: [{ anything: true }] });
    stored.set('bestie-recap', theirs);
    expect(listSaved()).toEqual([]);
    expect(keep(chat('Dana'))).toBe(false);
    expect(forgetAll()).toBe(false);
    expect(stored.get('bestie-recap')).toBe(theirs);
  });
});

describe('the very same count', () => {
  it('is told from a different count of the same chat', () => {
    keep(chat('Dana'), 1);
    expect(savedCopy(chat('Dana'))?.savedAt).toBe(1);
    const later = chat('Dana');
    expect(savedCopy({ ...later, stats: { ...later.stats, total: 7 } })).toBeUndefined();
    expect(savedCopy(chat('Timur'))).toBeUndefined();
  });
});
