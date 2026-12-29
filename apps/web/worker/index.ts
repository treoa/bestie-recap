// Keeps two things: the rounded totals of each newly counted recap, and the locked copies of
// recaps that someone asked to open on another device, which it cannot read. The site itself
// is on GitHub Pages, and any other address here forwards to it. This reads a request's path,
// origin and body and nothing else about it, stores no address, and logs nothing.

import { SHARED_FIELDS, readSharedNumbers, type SharedNumbers } from '@bestie/core';
import { MAX_PARTS, MAX_SEALED, PART } from '../src/share/limits.ts';

/** The two bindings in wrangler.jsonc, as far as they are used here. */
interface Statement {
  bind(...values: (string | number | null)[]): Statement;
  run(): Promise<unknown>;
  /** The first row, or null. */
  first(): Promise<Record<string, unknown> | null>;
}
export interface Env {
  DB: {
    prepare(sql: string): Statement;
    /** Runs them in order, in one transaction. */
    batch(statements: Statement[]): Promise<unknown>;
  };
  /** Where the site is. Only a page at its origin may send or ask for anything. */
  SITE: string;
}

type Answer = [status: number, text?: string];

// Far above real use. They bound what someone sending rubbish can pile up. Not exported: the
// runtime takes every export of this file for a handler and refuses a number.
const ROWS_A_MONTH = 10_000;
const COPIES_A_MONTH = 1_000;
const MAX_TOTALS = 1024;
// What all the copies' messages may take, which leaves the database room for the rest.
const MAX_STORED = 300_000_000;

// A running count, so that a post reads one row and not the whole month. It stops one past
// the limit, after which a post writes nothing.
const COUNT =
  'INSERT INTO months (month, posts) VALUES (?, 1) ' +
  'ON CONFLICT (month) DO UPDATE SET posts = posts + 1 WHERE posts <= ?';
const WITHIN = 'WHERE (SELECT posts FROM months WHERE month = ?) <= ?';
const columns = ['month', ...SHARED_FIELDS];
const INSERT =
  `INSERT INTO totals (${columns.join(', ')}) ` +
  `SELECT ${columns.map(() => '?').join(', ')} ${WITHIN}`;
const KEEP_COPY =
  `INSERT INTO recaps (id, month, sealed, eraser, pieces) SELECT ?, ?, ?, ?, ? ${WITHIN}`;
const STORED = 'SELECT COALESCE(SUM(LENGTH(data)), 0) AS used FROM parts';
// One of each number the copy announced, and none once the room is gone.
const KEEP_PART =
  'INSERT OR IGNORE INTO parts (id, n, data) SELECT ?, ?, ? ' +
  'WHERE EXISTS (SELECT 1 FROM recaps WHERE id = ? AND pieces > ?) ' +
  `AND (${STORED}) <= ?`;
// Pieces whose copy is gone.
const STRAY = 'DELETE FROM parts WHERE id NOT IN (SELECT id FROM recaps)';
// '<=', so that nothing is ever kept for longer than twelve months.
const OLD = "WHERE month <= strftime('%Y-%m', 'now', '-12 months')";

const thisMonth = () => new Date().toISOString().slice(0, 7);

/** The body as text, or null once it passes the limit, with the rest left unread. */
async function readShort(request: Request, limit: number): Promise<string | null> {
  // The header can be left out, so the body is also counted as it arrives.
  if (Number(request.headers.get('content-length')) > limit) return null;
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

function parse(body: string): unknown {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
}

/** Takes one set of totals. */
async function keepTotals(request: Request, env: Env): Promise<Answer> {
  const body = await readShort(request, MAX_TOTALS);
  if (body === null) return [413];
  const numbers: SharedNumbers | null = readSharedNumbers(parse(body));
  if (!numbers) return [400];
  // The month is all that is added. No address; the database's own backups can still show
  // roughly when a row came in.
  const month = thisMonth();
  const values = SHARED_FIELDS.map((field) => numbers[field]);
  await env.DB.batch([
    env.DB.prepare(COUNT).bind(month, ROWS_A_MONTH),
    env.DB.prepare(INSERT).bind(month, ...values, month, ROWS_A_MONTH),
  ]);
  return [204];
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

const exists = (env: Env, id: string) =>
  env.DB.prepare('SELECT 1 AS found FROM recaps WHERE id = ?').bind(id).first();

/** Takes one locked copy and says where it is. */
async function keepCopy(request: Request, env: Env): Promise<Answer> {
  // The copy and, around it, the hash that guards deletion.
  const body = await readShort(request, MAX_SEALED + 200);
  if (body === null) return [413];
  const given = parse(body) as { sealed?: unknown; check?: unknown; parts?: unknown } | null;
  // A page from before messages could go with a copy announces no pieces.
  const { sealed, check, parts = 0 } = given ?? {};
  if (
    typeof sealed !== 'string' ||
    sealed.length > MAX_SEALED ||
    !/^[A-Za-z0-9_-]+$/.test(sealed) ||
    typeof check !== 'string' ||
    !/^[0-9a-f]{64}$/.test(check) ||
    typeof parts !== 'number' ||
    !Number.isInteger(parts) ||
    parts < 0 ||
    parts > MAX_PARTS
  ) {
    return [400];
  }
  if (parts > 0) {
    const used = Number((await env.DB.prepare(STORED).first())?.['used']);
    if (used + parts * PART > MAX_STORED) return [507];
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  const month = thisMonth();
  const counter = `copies:${month}`;
  await env.DB.batch([
    env.DB.prepare(COUNT).bind(counter, COPIES_A_MONTH),
    env.DB.prepare(KEEP_COPY).bind(id, month, sealed, check, parts, counter, COPIES_A_MONTH),
  ]);
  return (await exists(env, id)) ? [201, id] : [503];
}

async function giveCopy(env: Env, id: string): Promise<Answer> {
  const row = await env.DB.prepare('SELECT sealed FROM recaps WHERE id = ?').bind(id).first();
  return typeof row?.['sealed'] === 'string' ? [200, row['sealed']] : [404];
}

/** Takes one piece of a copy's messages. */
async function keepPart(request: Request, env: Env, id: string, n: number): Promise<Answer> {
  const data = await readShort(request, PART);
  if (data === null) return [413];
  if (!/^[A-Za-z0-9_-]+$/.test(data)) return [400];
  await env.DB.prepare(KEEP_PART)
    .bind(id, n, data, id, n, MAX_STORED - data.length)
    .run();
  const kept = await env.DB.prepare('SELECT 1 AS found FROM parts WHERE id = ? AND n = ?')
    .bind(id, n)
    .first();
  return kept ? [204] : [404];
}

async function givePart(env: Env, id: string, n: number): Promise<Answer> {
  const row = await env.DB.prepare('SELECT data FROM parts WHERE id = ? AND n = ?')
    .bind(id, n)
    .first();
  return typeof row?.['data'] === 'string' ? [200, row['data']] : [404];
}

async function eraseCopy(request: Request, env: Env, id: string): Promise<Answer> {
  const eraser = await readShort(request, 64);
  if (eraser === null) return [413];
  await env.DB.batch([
    env.DB.prepare('DELETE FROM recaps WHERE id = ? AND eraser = ?').bind(id, await sha256(eraser)),
    env.DB.prepare(STRAY),
  ]);
  // Still there: the one asking did not hold the link.
  return (await exists(env, id)) ? [403] : [204];
}

async function answer(request: Request, env: Env, path: string): Promise<Answer> {
  // A browser says which page asks. Only our own may.
  if (request.headers.get('origin') !== new URL(env.SITE).origin) return [403];
  const [, id, erase, part] =
    /^\/api\/recap\/([A-Za-z0-9_-]{22})(?:(\/delete)|\/part\/(\d{1,2}))?$/.exec(path) ?? [];
  const posted = request.method === 'POST';
  if (path === '/api/stats') return posted ? keepTotals(request, env) : [405];
  if (path === '/api/recap') return posted ? keepCopy(request, env) : [405];
  if (!id) return [404];
  if (erase) return posted ? eraseCopy(request, env, id) : [405];
  if (part !== undefined) {
    if (posted) return keepPart(request, env, id, Number(part));
    return request.method === 'GET' ? givePart(env, id, Number(part)) : [405];
  }
  return request.method === 'GET' ? giveCopy(env, id) : [405];
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    // Links to the copy of the site that used to be served from here still arrive.
    if (!pathname.startsWith('/api/')) return Response.redirect(env.SITE, 302);
    const [status, text] = await answer(request, env, pathname);
    const headers = new Headers({ 'cache-control': 'no-store' });
    // Lets the site read the answer; without it the browser logs an error there.
    const origin = request.headers.get('origin');
    if (origin === new URL(env.SITE).origin) headers.set('access-control-allow-origin', origin);
    return new Response(text ?? null, { status, headers });
  },

  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await env.DB.prepare(`DELETE FROM totals ${OLD}`).run();
    await env.DB.prepare(`DELETE FROM recaps ${OLD}`).run();
    // A copy whose upload was never finished opens nowhere.
    await env.DB.prepare(
      'DELETE FROM recaps WHERE pieces > (SELECT COUNT(*) FROM parts WHERE parts.id = recaps.id)',
    ).run();
    await env.DB.prepare(STRAY).run();
  },
};
