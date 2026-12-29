# Bestie Recap

A 2026 recap of one private Telegram chat, as 1080x1920 story cards. `SPEC.md` is the brief and `README.md` says what is built. Read SPEC section 2 before changing anything that touches login, data or the network.

## Commands

From the repo root (Node 24+, pnpm 9.15):

- `pnpm check` - type check, lint, unit tests
- `pnpm vitest run packages/core` - unit tests of one package
- `pnpm e2e` - builds, then Chromium and WebKit at 360x800 and 390x844 (about 1.5 minutes)
- `pnpm --filter @bestie/web e2e --project=chromium-360x800 -g "<test name>"` - one browser test
- `pnpm --filter @bestie/web dev`, `build`, `preview` - preview serves the built site on :4173

## Hard rules

- Telegram access is read only: never send, mark as read or change anything in an account.
- Nothing is logged. Finished recaps (names and counts) are kept in localStorage by `apps/web/src/saved.ts`.
- Messages leave the device only inside a locked copy somebody asks for (`share/link.ts`); the server never gets anything it can read. A build with `VITE_KEEP_MESSAGES=1` (the published one) keeps them, encrypted, in IndexedDB (`apps/web/src/messages.ts`), for counting a recap again. `pack.ts` is the one format for both.
- A new figure in `RecapStats` drops saved recaps that lack it, unless `recountSaved` (`saved.ts`, run from `App.tsx`) can count them again from kept messages.
- The login is kept in localStorage by `apps/web/src/telegram/kept-login.ts`, so a new recap needs no code (user's choice, 30 Dec 2026). That key is the whole account: it never leaves the browser except to Telegram, and only "Log out", a week unused or a dead key removes it. One tab at a time connects (`telegram/one-tab.ts`).
- In Part A nothing leaves the browser except to Telegram, with two exceptions (SPEC rule 4), both to our Worker (`apps/web/worker`): rounded pair totals, sent once for each newly counted recap, with a notice; and, only when asked, a locked copy of a finished recap for another device, with its messages unless the user clears that box (`apps/web/src/share/link.ts`). Adding a field to the totals needs the user's yes.
- Lint bans the storage and network globals and `console` in `apps/web/src`; don't work around it. `fetch` is allowed in `apps/web/src/share/numbers.ts` and `link.ts` alone, `localStorage` in `apps/web/src/saved.ts` and `telegram/kept-login.ts` alone, `indexedDB` in `apps/web/src/messages.ts` alone.
- A file that is the Worker's entry may export only handlers, or the runtime refuses to start.
- No AI or ML on Telegram data, only plain statistics. This is about the product, not about using agents to write it.
- Never ask for a login code or password, and don't open `apps/web/.env.local`. The user does real logins in their own browser; tests use fakes.
- No "Telegram" in the app name and no Telegram logo.
- SPEC section 8 has stop points. Stop at each one for the user.

## Things that will bite you

- The Content-Security-Policy exists only in the built site (`apps/web/vite.config.ts`). Check anything about network or assets with `build` + `preview` or `pnpm e2e`, not `dev`.
- `VITE_TG_API_ID` and `VITE_TG_API_HASH` are compiled into the bundle, so rebuild after changing them. The e2e config replaces them with dummies.
- Browser tests fail on any console output.
- Card lettering goes through `text()` in `apps/web/src/cards/svg.ts`, which repeats it in `data-text`. The tests that prove a hidden name or top word is absent read that attribute.
- A recap arriving by link is untrusted. `apps/web/src/share/check.ts` checks every field; a new figure in `RecapStats` will not type-check until it has a check there.
- `App.tsx` keeps `Mine` mounted and hidden behind the story. Unmounting it only drops the connection when the login is kept, and logs out when the browser would not store it.
- `apps/web/src/cards/glyphs.ts` and `prints.ts` are generated: change `apps/web/scripts/build_glyphs.py` or `build_art.py`, not the output.
- `packages/core/test/fixture.ts` was worked out by hand before the code. If a test disagrees, re-derive by hand; never paste in core's output.
- Only the lead session changes `packages/core/src/types.ts`.
- Only `apps/web/src/telegram/mtcute.ts` imports the Telegram library, and it is loaded on demand so the demo never downloads it.
- A QR login is heard only by a client with `disableUpdates: false, updates: false` (`mtcute.ts`); the other client has updates off.
- mtcute re-sends an unanswered request, sign-in included, when a connection stalls, and the app cannot stop it. Don't claim send-once, and don't add retries for `auth.*` or `account.*`.
- Before using a library or Telegram method, confirm it in the installed types or official docs.

## Design direction (user feedback, 25 Dec 2026)

The user approved porting the mockup design (29 Dec 2026), without reactions, and the cards draw it. Pages the mockups did not cover were styled to match; the user has not reviewed those.

- It must not feel AI-generated: visible paper grain and real artwork, not clip art.
- Art and words must mean something about that pair, taken from their own numbers.
- One font for Latin, Russian and Kazakh. The user asked for a more modern one (29 Dec): TikTok Sans. Japanese words in Latin letters; kanji and kana only as decoration (Dela Gothic One).
- The grain of the references, art and effects that belong together, and variety that interests both people (29 Dec).
- Asked for: a GitHub-style activity grid, word of the year, reactions, streak.

## Agents and models

- Set `model` on every Agent call: `opus` for planning, design decisions, calculations, brainstorming and review; `sonnet` for searching, fetching, reading and summarising.
- Writing code: the lead session does it by default. Give `sonnet` only a tightly specified piece inside one folder, and have `opus` review anything that touches login, data or network.
- `.claude/agents/` has `privacy-reviewer` (opus, reports only) and `docs-checker` (sonnet, confirms APIs).
- Repeat the no-inline-code rule in every agent brief; agents have broken it before.
- Don't add `.md` files or folders the user didn't ask for.
