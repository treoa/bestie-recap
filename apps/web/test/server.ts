// The Worker's database, played by SQLite itself with the real schema.

import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { Env } from '../worker/index.ts';

/** Where the site is, and where the Worker is. */
export const ORIGIN = 'https://pages.example';
export const SERVER = 'https://recap.example';

export function setUp() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../worker/schema.sql', import.meta.url), 'utf8'));
  const env: Env = {
    DB: {
      prepare: (sql) => {
        let values: (string | number | null)[] = [];
        const statement = {
          bind: (...given: (string | number | null)[]) => {
            values = given;
            return statement;
          },
          run: () => Promise.resolve(db.prepare(sql).run(...values)),
          first: () => Promise.resolve(db.prepare(sql).get(...values) ?? null),
        };
        return statement;
      },
      batch: async (statements) => {
        for (const statement of statements) await statement.run();
      },
    },
    SITE: `${ORIGIN}/recap/`,
  };
  const rows = () => db.prepare('SELECT * FROM totals').all();
  const copies = () => db.prepare('SELECT * FROM recaps').all();
  return { db, env, rows, copies };
}
