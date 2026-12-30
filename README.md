# Bestie Recap

A New Year recap of one private chat with your best friend, as story cards.

Unofficial. Uses the Telegram API. Not affiliated with Telegram.

## Where it stands

| Part | State |
|---|---|
| Statistics (`packages/core`) | done |
| Recap Page, demo mode, cards, image export | done |
| Login | works against Telegram; counting and logging out tried on real accounts |
| Friend picker, history fetching, logout | done |
| Recap from a chat export, without login | built from Telegram Desktop's source; not yet tried with a real export |
| Saved recaps | done |
| Open on another device, by link | done; tried between two browser profiles, not yet two real devices |
| Deployment | site on GitHub Pages, data on a Cloudflare Worker; guides below |
| Privacy page, full security review | not done |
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

## Logging in by QR code

"Scan a QR code" on the first login step shows a code that a phone already in Telegram scans
under Settings > Devices > Link Desktop Device. No number or login code is typed; an account
with two-step verification is still asked for its password. It needs two screens: both
official phone apps refuse the login link when it is opened on the phone itself
([Android](https://github.com/TelegramMessenger/Telegram-Android/blob/4a0740dc2a41e53bbb563eee9dafdcf3999bb8d7/TMessagesProj/src/main/java/org/telegram/ui/LaunchActivity.java#L4177-L4183),
[iOS](https://github.com/TelegramMessenger/Telegram-iOS/blob/4334a025cfdfcbf10ed5d98d5f07914797e7c19f/submodules/TelegramUI/Sources/OpenUrl.swift#L591-L603)).
It gives the same access as the code does ([protocol](https://core.telegram.org/api/qr-login)).
Tried against a stand-in only, not yet with a real phone.

## A recap without logging in

In Telegram Desktop: open the chat, then its menu, "Export chat history", format
"Machine-readable JSON". Choose the `result.json` it writes under "No login? Use a
chat export from a computer", a link on the first login step. The page reads the file on the device and opens no connection to Telegram.

- Only one private chat at a time; a whole-account export is refused.
- Telegram may hold an export back for a while, and offers none when either side has
  turned sharing off for the chat.
- A bot cannot do this: bots are not given a chat's history, and a connected business bot
  receives only messages sent after it is connected.

## Layout

```
packages/core   pure statistics, no network and no DOM; sample chat for demo mode
apps/web        Vite and React, static output; worker/ is the Cloudflare Worker
```

Card images are plain SVG built by functions in `apps/web/src/cards`, so the screen
and the exported PNG cannot differ. The story is a cover page followed by the cards.

An SVG image cannot load page fonts, so card lettering is drawn as outlines taken from
TikTok Sans, and the Japanese characters from Dela Gothic One (both SIL Open Font
License; `apps/web/public/tiktoksans-OFL.txt` and `dela-OFL.txt` are published with the
site as the licence requires). The outlines are in the generated file `glyphs.ts`;
`apps/web/scripts/build_glyphs.py` rebuilds it and the two page fonts. Emoji and scripts
other than Latin and Russian or Kazakh Cyrillic use the device's own font.

The prints on the cards are public-domain Japanese woodblocks, reprinted in black and
orange, and the paper grain is a generated tile. Both travel inside each card, in the
generated file `prints.ts`; `apps/web/scripts/build_art.py` rebuilds it from the sources
in `design/mockups`. To use your own picture for one, save it there as
`art-src/own-<name>.jpg` or `.png`, with a name from the script's `PRINTS` list, and run
the script. Credits are in `apps/web/public/art-credits.txt`. Everything else is drawn in
code. The grain also makes a shared image large, about 2.5 to 4 MB as a PNG.

The cover gives the pair one Japanese word, and "You two" one habit each, from plain
counts against fixed lines (`packages/core/src/traits.ts`). A habit goes only to the
person who does that thing more than the other.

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
- Words: at least 3 letters; links, mentions, numbers and English, Russian and Kazakh
  stop words are left out; capitals are ignored and ё counts as е. The five most used are
  listed for each, and only those said 3 times or more. Forwarded messages do not count
  towards anyone's words.
- Scripts written without spaces (Japanese, Chinese, Thai and the like) give no words: a
  "word" there could be a whole sentence.
- A word written with three or more of a letter in a row ("EMAAAA") is counted with its
  plain spelling, chosen by which the chat itself uses, and also as "drawn out".
  Laughter typed in letters is counted apart.
- Own word: said at least 5 times by one and never by the other.
- Shout: a message with 3 or more capital letters and no small ones. Question: a message
  with a question mark. In a row: the most messages one sent before the other spoke,
  within a conversation. Night: messages from 00:00 to 04:59.
- Longest silence: the longest gap between two messages of the year.
- Voice minutes cover voice messages only, not round videos or calls.

A card is hidden when its data is thin. The thresholds are in
`packages/core/src/cards.ts`.

## Environment variables

Demo mode needs none. `.env.example` lists the variables for login and the bot.
`VITE_TG_API_ID` and `VITE_TG_API_HASH` are readable by anyone who opens the built
site: a browser-only app cannot hide them. `VITE_SHARE_NUMBERS=1` turns on the sending of
rounded totals, the links to other devices and the notices about both; `pages:build` sets
it, so leave it out of `.env.local`. `VITE_KEEP_MESSAGES=1` keeps the messages read on the
user's device (below); `pages:build` sets it too.

## Privacy design

- No third-party scripts, analytics services or remote fonts. A copy built with
  `pnpm --filter @bestie/web build` has no backend: nothing goes anywhere but to Telegram.
- The public site sends two things to our Worker, and nothing else.
- First, each newly counted recap sends rounded totals for the pair. They are counts of
  messages, active days, streak, conversations, voice notes and their length, photos,
  stickers, the busiest day, the longest silence, night messages, laughs, messages in
  capitals and questions; one reply time halfway between the two typical ones; the busiest
  hour, weekday and month; and the year. `packages/core/src/shared.ts` is the full list. No
  messages, words, emojis, names, identifiers, dates or per-person figures. The intro and
  the screen after the count say so; there is no way to turn it off. A row can still be
  traced by whoever holds both the table and that pair's exact card figures, so don't call
  the data anonymous. The Worker adds the month received, reads no address, has logging off
  and deletes rows within 12 months; Cloudflare's database backups keep them up to 30 days
  more. Cloudflare, as the host, sees each visitor's IP address, as any host does. Anyone
  can post made-up rows, so read the figures as indicative.
- Second, only when someone presses "Open on another device" and then "Make the link": the
  finished recap (both first names, counts and dates, top emojis and words) is encrypted in
  the browser with a new AES-GCM key and the result is kept for up to 12 months (database
  backups up to 30 days more). Where the device has the messages the recap was counted
  from, they go too, gzipped and encrypted with the same key, in pieces; a ticked box that
  can be cleared. The device opening the link counts the recap again from them, so a link
  made before a new figure existed shows it, with no login and no second reading; saving the
  recap there keeps the messages there too. The key is in the link, after `#`, and is never
  sent to the Worker, which therefore cannot read any of it. **Anyone who has such a link
  can read the whole chat** and delete the copy. The device that made the link can delete it
  while that recap is still saved there; a device that opened it can delete it until the
  page is left. Logging out, or Telegram ending the login, leaves the device only the means to
  delete the copy of a link that opens the chat, not the key to read it, so that whoever uses the browser next cannot take it; the copy stays up and the
  link keeps working. Deleting the recap still deletes the copy. After the
  unused week the messages stay, so whoever uses the browser can still make a new link.
  Messages a link brought are used to count that recap again and never to shorten a later
  reading. They replace messages read on the device only where they go further. A recap arriving by link is checked field by field, messages included, and
  saved only on a tap. The browser's own history can keep the whole link, key included, so
  on a shared computer delete the online copy. All this protects against a leaked database,
  not against a changed site: whoever can publish the site can read anything it handles.
- The built page carries a Content-Security-Policy that allows its own origin, the five
  `wss://*.web.telegram.org` hosts and WebAssembly (the Telegram library's ciphers). The
  public build also allows the Worker's address.
- Finished recaps are kept in the browser's localStorage, up to 12: both first names, the
  counts and dates, top emojis and each one's most used and drawn-out words. Never
  messages. Anyone using the
  same browser can open them; "My recaps" deletes them. No cookies, and nothing is logged.
- A build with `VITE_KEEP_MESSAGES=1`, as `pages:build` makes, also keeps the messages it
  read, so that a recap can be counted again without reading the chat again, and a later
  build with a new figure can fill it in. They are the text, time, sender and kind of each
  message of the year, in the browser's IndexedDB, gzipped and encrypted with AES-GCM under
  a key that cannot be read out of the browser. That keeps readable words off the disk; it
  does not protect against whoever can run a script on the site's address, who can use the
  key and the login too. Kept only for chats whose recap is saved. "Log out", a login
  Telegram has ended and deleting the recap delete them; the unused week ends the login and
  leaves them. A chat with a message set to delete itself is never kept: Telegram's
  [API terms](https://core.telegram.org/api/terms) forbid keeping such content from
  disappearing, and the caption of view-once media is not read at all. Each copy is marked
  with its account and time zone. Counting again reads only what is newer than the copy, so
  a message edited or deleted in Telegram since stays in the copy as it was. When a new
  build has a new figure, saved recaps are counted again from the copies on the next visit;
  one with no copy is dropped, as before. A figure built from something the copy does not
  hold, such as reactions, would still need one full reading. Safari deletes what a site has
  stored after [seven days of Safari use](https://webkit.org/tracking-prevention/) without a
  tap on it, unless the site is on the home screen, so there the link is what lasts.
- Login reads only: it lists chats, asks for Telegram's most-messaged ranking, reads each
  chat you pick and, if you search, reads your contact list and sends the typed text to
  Telegram's search.
- The login is kept in localStorage, so the next recap needs no code: the session key, the
  account number and the first name, and no contacts or chats. **That key is the whole
  account.** Anyone using the same browser, and any script served from the same address,
  can use it, so put nothing you do not trust on that address. "Log out" takes it off the
  device first and then ends it at Telegram. A login unused for 7 days is ended the next
  time the site is opened. Clearing site data, closing a private window, or Safari's own
  deletion after seven days of use without a visit
  ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)) drops
  the key without logging out. It can always be ended under Settings > Devices.
- For a QR login the client takes what Telegram sends unasked, which is how a scan is
  announced. The library keeps no update state then, and the app reads none of the rest.
- One tab at a time uses the login. Telegram ends a key that arrives over two connections at
  once ([errors](https://core.telegram.org/api/errors)).
- If the browser will not store it, the login lives in memory and ends on leaving or after
  15 idle minutes.
- The page refuses to run inside a frame.
- The words stay covered until the user presses "Show the words", and always while the
  friend's name is hidden or replaced.

## Deployment

Two parts: the site is static files on GitHub Pages, and a small Cloudflare Worker with a
database takes the totals and holds the locked copies. The Worker serves no site; any
other address on it forwards to GitHub.

### The site

It is served at `https://treo.is-a.dev/bestie-recap/`, from the `gh-pages` branch of the
private repo `treoa/bestie-recap`. That branch holds only built files; `main` and
`recap-2026` there hold the source. To publish a change, from the root of this repo:

```sh
pnpm --filter @bestie/web pages:build      # into apps/web/dist-pages, with .env.local keys
git clone -b gh-pages https://github.com/treoa/bestie-recap.git ../bestie-recap-pages  # once
rsync -a --delete --exclude .git apps/web/dist-pages/ ../bestie-recap-pages/
touch ../bestie-recap-pages/.nojekyll      # or Pages runs the files through Jekyll
git -C ../bestie-recap-pages add -A
git -C ../bestie-recap-pages -c user.name=treoa -c user.email=40723792+treoa@users.noreply.github.com commit -m Publish
git -C ../bestie-recap-pages push
```

`pages:build` points the site at the Worker. Set `VITE_SHARE_NUMBERS=` and
`VITE_STATS_ORIGIN=` (both empty) to build a copy that sends nothing and offers no links.

Weak points of this hosting:

- Pages sets no headers of ours, so there is no `frame-ancestors`. Only the check in
  `main.tsx` stops the page being framed.
- Every page on `treo.is-a.dev` is one origin. A script on any of them could read the saved
  recaps, **take a kept login and with it the whole Telegram account**, and tamper with this
  page. Put no third-party script on any of them.
- GitHub says Pages should not be used for sending passwords or card numbers.
- `is-a.dev` owns the domain and can change or withdraw a name.

### Moving to an address of its own

On a shared address every other page can reach the login, so the app should have its own.
A free GitHub organisation gives one, `<name>.github.io`, served from a public repository
of that name ([plans](https://docs.github.com/en/get-started/learning-about-github/githubs-plans),
[create one](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/creating-a-new-organization-from-scratch)).

1. Build with `PAGES_BASE=/ pnpm --filter @bestie/web pages:build` and publish to that
   repository, built files only.
2. Set `SITE` in `wrangler.jsonc` to the new address and `pnpm cf:deploy`.
3. Replace the old site with a page that removes `bestie-recap-login` from localStorage
   and links to the new one. A plain redirect would leave logins behind on the old address.

Saved logins and recaps do not move with it: everyone logs in once more.

### The Worker

All commands run in `apps/web`, after `pnpm install --frozen-lockfile`.

```sh
pnpm exec wrangler login                               # opens a browser
pnpm exec wrangler d1 create bestie-recap-stats --binding DB  # first time: writes its id into wrangler.jsonc
pnpm cf:db                                             # creates the tables that are missing
pnpm cf:deploy
```

`SITE` in `wrangler.jsonc` is the only page allowed to talk to it. A totals table made
before 29 December 2026 needs `worker/add-columns.sql` run once. A database made before
messages could go with a copy needs `worker/add-parts.sql` run once, then `pnpm cf:db`,
and both before the new Worker is deployed. `pnpm cf:dev` runs the
Worker on this computer with a local database. To read the totals:

```sh
pnpm exec wrangler d1 execute bestie-recap-stats --remote --command "SELECT * FROM totals"
```

The free plan allows 500 MB for the database and 100,000 written rows a day. Copies are
capped at 1,000 a month, the recap in each at 32 KB, its messages at about 6 MB packed, and
all messages together at 1,200 pieces of up to 250 KB (about 1,200 small chats, or 60 to 80
of 100,000 messages); past that a link carries the recap only. Anyone can post
made-up rows or copies up to the caps, since the Worker looks at no address, so a stranger
could use up the room for messages.

## Limits

- Tested in Playwright's Chromium and WebKit on macOS. Not yet on a real phone, in
  real Safari or in Telegram's in-app browser.
- Sharing needs HTTPS. Over plain HTTP the button saves the image instead.
- The Telegram library repeats a request that a stalled connection left unanswered,
  sign-in included, so a poor network can deliver two login codes. Use the newest.
- The Kazakh stop word list has not been reviewed by a native reader.
