import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildDemoRecap } from '../src/demo.ts';
import {
  forget,
  forgetAll,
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
