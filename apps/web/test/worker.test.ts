import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { computeRecap, sharedNumbers } from '@bestie/core';
import { createSampleChat } from '@bestie/core/sample';
import { describe, expect, it, vi } from 'vitest';
import { MAX_PARTS, MAX_SEALED, PART } from '../src/share/limits.ts';
import * as entry from '../worker/index.ts';
import worker, { type Env } from '../worker/index.ts';
import { ORIGIN, SERVER, setUp } from './server.ts';

/** Written out on purpose, to document the intended limits. */
const ROWS_A_MONTH = 10_000;
const COPIES_A_MONTH = 1_000;
const chat = createSampleChat();
const numbers = sharedNumbers(
  computeRecap(chat.messages, { period: chat.period, timeZone: chat.timeZone }),
);

const post = (body: string, headers: Record<string, string> = { origin: ORIGIN }) =>
  new Request(`${SERVER}/api/stats`, { method: 'POST', body, headers });
const status = async (request: Request, env: Env) => (await worker.fetch(request, env)).status;

describe('the server side', () => {
  it('keeps one row of exactly the figures sent, dated to the month', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T13:45:00Z'), toFake: ['Date'] });
    const { env, rows } = setUp();
    expect(await status(post(JSON.stringify(numbers)), env)).toBe(204);
    expect(rows()).toEqual([{ month: '2026-12', ...numbers }]);
    vi.useRealTimers();
  });

  it.each([
    ['a GET', new Request(`${SERVER}/api/stats`, { headers: { origin: ORIGIN } }), 405],
    ['another site', post(JSON.stringify(numbers), { origin: 'https://other.example' }), 403],
    ['no origin', post(JSON.stringify(numbers), {}), 403],
    ['its own address', post(JSON.stringify(numbers), { origin: SERVER }), 403],
    ['not JSON', post('{'), 400],
    ['a name added', post(JSON.stringify({ ...numbers, name: 'Aida' })), 400],
    ['a long body', post(' '.repeat(2000)), 413],
  ])('refuses %s and keeps nothing', async (_, request, expected) => {
    const { env, rows } = setUp();
    expect(await status(request, env)).toBe(expected);
    expect(rows()).toEqual([]);
  });

  it('takes the totals of the site alone, and lets it read the answer', async () => {
    const { env, rows } = setUp();
    const from = (origin: string) => post(JSON.stringify(numbers), { origin });

    const answer = await worker.fetch(from('https://pages.example'), env);
    expect(answer.status).toBe(204);
    expect(answer.headers.get('access-control-allow-origin')).toBe('https://pages.example');
    expect(rows()).toHaveLength(1);

    for (const origin of ['https://pages.example.evil.example', 'http://pages.example', 'null']) {
      const refused = await worker.fetch(from(origin), env);
      expect(refused.status).toBe(403);
      expect(refused.headers.get('access-control-allow-origin')).toBeNull();
    }
    expect(rows()).toHaveLength(1);
  });

  it('stops adding rows at the month’s limit, and then stops writing', async () => {
    const { db, env, rows } = setUp();
    const month = new Date().toISOString().slice(0, 7);
    db.exec(`INSERT INTO months VALUES ('${month}', ${ROWS_A_MONTH - 1})`);
    for (let i = 0; i < 3; i++) await worker.fetch(post(JSON.stringify(numbers)), env);
    expect(rows()).toHaveLength(1);
    expect(db.prepare('SELECT posts FROM months').get()).toEqual({ posts: ROWS_A_MONTH + 1 });
  });

  it('deletes rows that are twelve months old, and no newer ones', async () => {
    const { db, env } = setUp();
    for (const age of [0, 11, 12, 13]) {
      db.exec(
        'INSERT INTO totals (month, year, messages, activeDays, streakDays, conversations, ' +
          'voiceMessages, photos, stickers) ' +
          `VALUES (strftime('%Y-%m', 'now', '-${age} months'), ${age}, 0, 0, 0, 0, 0, 0, 0)`,
      );
    }
    await worker.scheduled(null, env);
    const kept = db.prepare('SELECT year FROM totals ORDER BY year').all();
    expect(kept.map((row) => row['year'])).toEqual([0, 11]);
  });

  // The Workers runtime only starts if every export of the entry file is a handler.
  it('exports nothing but its handlers', () => {
    expect(Object.keys(entry)).toEqual(['default']);
  });

  it('forwards everything but the API to the site', async () => {
    const { env } = setUp();
    for (const path of ['/', '/index.html', '/assets/index.js']) {
      const answer = await worker.fetch(new Request(`${SERVER}${path}`), env);
      expect(answer.status).toBe(302);
      expect(answer.headers.get('location')).toBe(env.SITE);
    }
    const other = new Request(`${SERVER}/api/other`, { headers: { origin: ORIGIN } });
    expect((await worker.fetch(other, env)).status).toBe(404);
  });

  it('can add the newer columns to a table made without them', () => {
    const { db } = setUp();
    const read = (file: string) => readFileSync(new URL(file, import.meta.url), 'utf8');
    const columns = (of: DatabaseSync) =>
      of.prepare('PRAGMA table_info(totals)').all().map((row) => row['name']);
    const older = new DatabaseSync(':memory:');
    older.exec(
      'CREATE TABLE totals (month TEXT, year INTEGER, messages INTEGER, activeDays INTEGER, ' +
        'streakDays INTEGER, conversations INTEGER, replySeconds INTEGER, ' +
        'voiceMessages INTEGER, photos INTEGER, stickers INTEGER)',
    );
    older.exec(read('../worker/add-columns.sql'));
    expect(columns(older)).toEqual(columns(db));
  });
});

describe('locked copies of recaps', () => {
  const hash = (text: string) => createHash('sha256').update(text).digest('hex');
  const eraser = hash('the key to it');
  const good = { sealed: 'c2VhbGVk_-9', check: hash(eraser) };

  const ask = (env: Env, path: string, body?: string, origin = ORIGIN) =>
    worker.fetch(
      new Request(`${SERVER}/api/recap${path}`, {
        ...(body !== undefined && { method: 'POST', body }),
        headers: { origin },
      }),
      env,
    );
  const put = async (env: Env) => {
    const answer = await ask(env, '', JSON.stringify(good));
    expect(answer.status).toBe(201);
    return answer.text();
  };

  it('takes one, gives it back to the site alone, and keeps only the month with it', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-29T13:45:00Z'), toFake: ['Date'] });
    const { env, copies, rows } = setUp();
    const id = await put(env);
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(copies()).toEqual([
      { id, month: '2026-12', sealed: good.sealed, eraser: good.check, pieces: 0 },
    ]);
    expect(rows()).toEqual([]);

    const got = await ask(env, `/${id}`);
    expect(got.status).toBe(200);
    expect(await got.text()).toBe(good.sealed);
    expect(got.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(got.headers.get('cache-control')).toBe('no-store');

    const other = await ask(env, `/${id}`, undefined, 'https://other.example');
    expect(other.status).toBe(403);
    expect(other.headers.get('access-control-allow-origin')).toBeNull();
    vi.useRealTimers();
  });

  it.each([
    ['not JSON', '{', 400],
    ['no hash', JSON.stringify({ sealed: 'abc' }), 400],
    ['a short hash', JSON.stringify({ ...good, check: 'ab' }), 400],
    ['text that is not locked data', JSON.stringify({ ...good, sealed: '<svg>' }), 400],
    ['too long a copy', JSON.stringify({ ...good, sealed: 'a'.repeat(MAX_SEALED + 1) }), 400],
    ['too long a body', 'a'.repeat(MAX_SEALED + 500), 413],
  ])('refuses %s and keeps nothing', async (_, body, expected) => {
    const { env, copies } = setUp();
    expect((await ask(env, '', body)).status).toBe(expected);
    expect(copies()).toEqual([]);
  });

  it('deletes one for whoever holds its link, and for nobody else', async () => {
    const { env, copies } = setUp();
    const id = await put(env);
    for (const wrong of ['', hash('another key'), good.check]) {
      expect((await ask(env, `/${id}/delete`, wrong)).status).toBe(403);
    }
    expect(copies()).toHaveLength(1);

    expect((await ask(env, `/${id}/delete`, eraser)).status).toBe(204);
    expect(copies()).toEqual([]);
    expect((await ask(env, `/${id}`)).status).toBe(404);
    // Deleting again isn't an error: the copy is gone either way.
    expect((await ask(env, `/${id}/delete`, eraser)).status).toBe(204);
  });

  it('stops taking them at the month’s limit, apart from the count of totals', async () => {
    const { db, env, copies, rows } = setUp();
    const month = new Date().toISOString().slice(0, 7);
    db.exec(`INSERT INTO months VALUES ('copies:${month}', ${COPIES_A_MONTH - 1})`);
    await put(env);
    for (let i = 0; i < 2; i++) {
      expect((await ask(env, '', JSON.stringify(good))).status).toBe(503);
    }
    expect(copies()).toHaveLength(1);
    await worker.fetch(post(JSON.stringify(numbers)), env);
    expect(rows()).toHaveLength(1);
  });

  const stored = (db: ReturnType<typeof setUp>['db']) =>
    db.prepare('SELECT n, data FROM parts ORDER BY n').all();
  const announce = async (env: Env, parts: number) => {
    const answer = await ask(env, '', JSON.stringify({ ...good, parts }));
    expect(answer.status).toBe(201);
    return answer.text();
  };

  it('takes the pieces a copy announced, once each, and gives them back', async () => {
    const { db, env } = setUp();
    const id = await announce(env, 2);
    expect((await ask(env, `/${id}/part/0`, 'abc')).status).toBe(204);
    expect((await ask(env, `/${id}/part/1`, 'def')).status).toBe(204);
    // Nothing is overwritten and nothing beyond the announced chunks is accepted.
    expect((await ask(env, `/${id}/part/0`, 'zzz')).status).toBe(204);
    expect((await ask(env, `/${id}/part/2`, 'ghi')).status).toBe(404);
    expect((await ask(env, `/${'x'.repeat(22)}/part/0`, 'ghi')).status).toBe(404);
    expect(stored(db)).toEqual([
      { n: 0, data: 'abc' },
      { n: 1, data: 'def' },
    ]);
    const got = await ask(env, `/${id}/part/1`);
    expect([got.status, await got.text()]).toEqual([200, 'def']);
    expect((await ask(env, `/${id}/part/1`, undefined, 'https://other.example')).status).toBe(403);

    expect((await ask(env, `/${id}/delete`, hash('wrong'))).status).toBe(403);
    expect(stored(db)).toHaveLength(2);
    expect((await ask(env, `/${id}/delete`, eraser)).status).toBe(204);
    expect(stored(db)).toEqual([]);
  });

  it.each([
    ['text that is not locked data', '<svg>', 400],
    ['too long a piece', 'a'.repeat(PART + 1), 413],
  ])('refuses %s as a piece', async (_, data, expected) => {
    const { db, env } = setUp();
    const id = await announce(env, 1);
    expect((await ask(env, `/${id}/part/0`, data)).status).toBe(expected);
    expect(stored(db)).toEqual([]);
  });

  it('refuses a copy that announces too many pieces', async () => {
    const { env, copies } = setUp();
    for (const parts of [MAX_PARTS + 1, -1, 1.5, '2']) {
      expect((await ask(env, '', JSON.stringify({ ...good, parts }))).status).toBe(400);
    }
    expect(copies()).toEqual([]);
  });

  it('clears away a copy whose pieces never all came', async () => {
    const { db, env, copies } = setUp();
    const whole = await announce(env, 1);
    await ask(env, `/${whole}/part/0`, 'abc');
    const half = await announce(env, 2);
    await ask(env, `/${half}/part/0`, 'def');
    await worker.scheduled(null, env);
    expect(copies().map((copy) => copy['id'])).toEqual([whole]);
    expect(stored(db)).toEqual([{ n: 0, data: 'abc' }]);
  });

  const reserved = (db: ReturnType<typeof setUp>['db']) =>
    db.prepare("SELECT posts FROM months WHERE month = 'pieces'").get()?.['posts'];

  it('sets room aside for the pieces, and gives it back to whoever may delete', async () => {
    const { db, env } = setUp();
    const id = await announce(env, 3);
    await announce(env, 2);
    expect(reserved(db)).toBe(5);
    await ask(env, `/${id}/delete`, hash('wrong'));
    expect(reserved(db)).toBe(5);
    await ask(env, `/${id}/delete`, eraser);
    expect(reserved(db)).toBe(2);
    await ask(env, `/${id}/delete`, eraser);
    expect(reserved(db)).toBe(2);
    // The daily cleanup removes copies that never got their chunks.
    await worker.scheduled(null, env);
    expect(reserved(db)).toBe(0);
  });

  it('takes no pieces once the room is all set aside, but still the recap', async () => {
    const { db, env, copies } = setUp();
    db.exec("INSERT INTO months VALUES ('pieces', 1199)");
    expect((await ask(env, '', JSON.stringify({ ...good, parts: 2 }))).status).toBe(507);
    await announce(env, 1);
    expect((await ask(env, '', JSON.stringify(good))).status).toBe(201);
    expect(copies()).toHaveLength(2);
  });

  it('deletes copies that are twelve months old', async () => {
    const { db, env } = setUp();
    for (const age of [0, 11, 12]) {
      db.exec(
        `INSERT INTO recaps VALUES ('${age}', strftime('%Y-%m', 'now', '-${age} months'), 's', 'e', 0)`,
      );
    }
    await worker.scheduled(null, env);
    expect(db.prepare('SELECT id FROM recaps ORDER BY id').all()).toEqual([
      { id: '0' },
      { id: '11' },
    ]);
  });
});
