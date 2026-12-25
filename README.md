# Bestie Recap

A New Year recap of one private chat with your best friend, as story cards.

Unofficial. Uses the Telegram API. Not affiliated with Telegram.

## Where it stands

| Part | State |
|---|---|
| Statistics (`packages/core`) | done |
| Recap Page, demo mode, cards, image export | done |
| Login, friend picker, history fetching, logout | built, not yet tried against Telegram |
| Deployment guide, privacy page, security review | not done |
| Companion bot | not built |

## Setup

Needs Node 24 or later and pnpm 9.15.

```sh
pnpm install --frozen-lockfile
pnpm --filter @bestie/web dev        # development server
pnpm --filter @bestie/web build      # static site in apps/web/dist
pnpm --filter @bestie/web preview    # serve the built site on http://localhost:4173
```

Checks:

```sh
pnpm check   # type check, lint, unit tests
pnpm --filter @bestie/web exec playwright install chromium webkit   # once
pnpm e2e     # builds, then runs Chromium and WebKit at 360x800 and 390x844
```

`.npmrc` turns off dependency install scripts.

## Login with a real account

1. Create an app at <https://my.telegram.org> ("API development tools").
2. Put its two values in `apps/web/.env.local` as `VITE_TG_API_ID` and `VITE_TG_API_HASH`.
   The file is ignored by git.
3. `pnpm --filter @bestie/web build && pnpm --filter @bestie/web preview`, then open
   <http://localhost:4173> in a browser on the same computer.

Test the built site: the Content-Security-Policy is only there. A phone needs the site
over HTTPS, because browsers offer no encryption functions to a plain `http://` address
other than localhost.

Telegram puts accounts that log in through unofficial clients under observation and
limits login attempts per day (see core.telegram.org/api/obtaining_api_id and
/api/auth).

## Layout

```
packages/core   pure statistics, no network and no DOM; sample chat for demo mode
apps/web        Vite and React, static output
```

Card images are plain SVG built by functions in `apps/web/src/cards`, so the screen
and the exported PNG cannot differ. The story is a cover page followed by the cards.

An SVG image cannot load page fonts, so card lettering is drawn as outlines taken from
Montserrat (SIL Open Font License, `apps/web/public/montserrat-OFL.txt`, which is
published with the site as the licence requires). The outlines are in
the generated file `glyphs.ts`; `apps/web/scripts/build_glyphs.py` rebuilds it. Emoji
and scripts other than Latin and Russian or Kazakh Cyrillic use the device's own font.
All artwork on the cards is drawn in code.

## How the numbers are defined

- Days, months and hours are local to the chosen time zone.
- A call counts as a message. Other service messages do not.
- A new conversation starts after 6 hours or more of silence. One already running at
  midnight on 1 January is not counted as a start.
- Reply time is the median, within a conversation, from the other person's last
  message to your first answer.
- Latest night: of messages sent from 00:00 to 04:59, the one latest in the night.
- Emojis: skin tones stay separate; spellings with and without the variation selector
  are merged.
- Top word: at least 3 letters; links, mentions, numbers and English, Russian and
  Kazakh stop words are left out; ё counts as е.
- Voice minutes cover voice messages only, not round videos or calls.

A card is hidden when its data is thin. The thresholds are in
`packages/core/src/cards.ts`.

## Environment variables

Demo mode needs none. `.env.example` lists the variables for login and the bot.
`VITE_TG_API_ID` and `VITE_TG_API_HASH` are readable by anyone who opens the built
site: a browser-only app cannot hide them.

## Privacy design

- No backend, analytics, third-party scripts or remote fonts.
- The built page carries a Content-Security-Policy that allows its own origin, the five
  `wss://*.web.telegram.org` hosts and WebAssembly (the Telegram library's ciphers).
- Nothing is written to cookies or browser storage, and nothing is logged.
- Login reads only: it lists chats and reads one history. The session is kept in memory
  and ended as soon as the counting is done, so a second friend needs a second login.
  Cancel, browser Back and 15 idle minutes also end it. Closing the tab first can leave
  it listed under Settings > Devices, where it can be removed.
- The page refuses to run inside a frame.
- The top word stays covered until the user turns it on.

## Deployment

Not written yet. One thing already known: a `<meta>` policy cannot set
`frame-ancestors`, so the host should also send
`Content-Security-Policy: frame-ancestors 'none'` as a header.

## Limits

- Tested in Playwright's Chromium and WebKit on macOS. Not yet on a real phone, in
  real Safari or in Telegram's in-app browser.
- Sharing needs HTTPS. Over plain HTTP the button saves the image instead.
- The Telegram library repeats a request that a stalled connection left unanswered,
  sign-in included, so a poor network can deliver two login codes. Use the newest.
- The Kazakh stop word list has not been reviewed by a native reader.
