<h1 align="center">Bestie Recap</h1>

<p align="center">Your 2026 in one private Telegram chat, as story cards you can save and share.</p>

<p align="center">
  <a href="https://treo.is-a.dev/bestie-recap/"><b>Open the app</b></a> ·
  <a href="#cards">Cards</a> ·
  <a href="#your-data">Your data</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="#deploying">Deploying</a>
</p>

<p align="center">
  <img src="design/card-cover.jpg" width="150" alt="Cover card: 2K26 Recap, with the pair's word for the year, hanabi (fireworks)">
  <img src="design/card-total.jpg" width="150" alt="All in: 4,559 messages between the two, 51% from Aida and 49% from Dana">
  <img src="design/card-days.jpg" width="150" alt="Day by day: the year as a grid of days, 310 of them with messages">
  <img src="design/card-streak.jpg" width="150" alt="On a roll: 67 days in a row, over a print of a carp climbing a waterfall">
  <img src="design/card-versus.jpg" width="150" alt="Versus: the two compared on messages, chats started, reply time and more">
</p>

<p align="center"><sub>Saved from the built-in demo. The chat and both names are invented.</sub></p>

<p align="center">Unofficial. Uses the Telegram API. Not affiliated with Telegram.</p>

## What it does

- Counts a year of one chat: messages, streaks, an activity grid, reply times, top words and
  emoji, voice notes and more.
- Gets the messages by logging in (with a code or a QR scan) or from a Telegram Desktop export.
- Draws 1080x1920 cards in your browser. No server renders anything.
- Saves finished recaps in the browser and can move one to another device with an encrypted link.
- Has a demo with an invented chat, no account needed.

Apart from signing in and out, it changes nothing in your account. It never sends a message or
marks one as read. The numbers are plain statistics; no AI or ML is run on anyone's messages.

## Cards

<p align="center">
  <img src="design/card-busiest-day.jpg" width="150" alt="Saturday: 193 messages in one day, 14 March">
  <img src="design/card-night.jpg" width="150" alt="Night: Dana was still up at 04:47 on 3 October">
  <img src="design/card-silence.jpg" width="150" alt="Quiet: the longest silence, 3 days, over a print of a village in snow">
  <img src="design/card-you-two.jpg" width="150" alt="You two: a Japanese word each, iidashippe for Aida and sokuresu for Dana">
  <img src="design/card-word.jpg" width="150" alt="Word of the year: coffee, said 717 times">
</p>

A cover, then up to twenty cards: the first message of the year, totals, a grid of every day,
months, the busiest day, the longest streak, your daily rhythm, the latest night, who starts,
reply times, the longest silence, a guessing game, a side-by-side comparison, a word for each of
you, emoji, the word of the year, your own words, the ones you drew out, voice notes, and photos
with stickers. A card is hidden when there is too little data for it.

## Making your recap

1. [Open the app](https://treo.is-a.dev/bestie-recap/) and press "Make my recap". "Try demo" shows
   the whole thing without an account.
2. Log in with your number and the code Telegram sends, scan a QR code, or use an export file.
3. Pick a friend and wait while the year is read.
4. Tap through the cards, then save or share the ones you like.

**QR login:** "Scan a QR code" on the first login step, then scan it with a phone that is already
in Telegram (Settings > Devices > Link Desktop Device). Two-step verification still asks for your
password. It takes two screens, since the official phone apps refuse the link on the phone
itself. It gives the same access as a code ([protocol](https://core.telegram.org/api/qr-login)).

**Export file:** in Telegram Desktop, open the chat, choose "Export chat history" from its menu
and the "Machine-readable JSON" format. On the site, follow "No login? Use a chat export from a
computer" and pick `result.json`. The file is read on your device; nothing connects to Telegram.
It works for one private chat at a time. Telegram may delay an export, and offers none if either
side has turned sharing off. A bot can't do this job: bots get no chat history, and a connected
business bot only receives messages sent after it was connected.

## Your data

There are no third-party scripts, analytics services or remote fonts. A plain
`pnpm --filter @bestie/web build` has no backend, so data goes nowhere but to Telegram. The
published site also sends two things to its own Cloudflare Worker, described next, and nothing
else.

| Data | Where it is | When it leaves your device |
|---|---|---|
| Your login | Your browser and Telegram. Kept until "Log out"; after a week unused, ended the next time the site is opened | Only to Telegram |
| The chat's messages | Counted in your browser. After a login the public site also keeps them there, encrypted | Only inside a link you make |
| Finished recaps | Your browser | Only inside a link you make |
| Rounded totals | The project's Cloudflare Worker, up to 12 months | Once for each new recap, with no opt-out |
| Encrypted copy | The same Worker, up to 12 months | Only when you ask for a link |

### Rounded totals

Sent once for each newly counted recap. The intro and the screen after counting say so, and there
is no way to turn it off.

- **Sent:** the year; rounded counts for the pair of messages, active days, streak,
  conversations, voice notes and their length, photos, stickers, busiest day, longest silence,
  night messages, laughs, messages in capitals and questions; one reply time halfway between the
  two typical ones; and the busiest hour, weekday and month.
  [`shared.ts`](packages/core/src/shared.ts) is the full list.
- **Not sent:** messages, words, emoji, names, identifiers, dates or per-person figures.

Someone who holds both the table and a pair's exact card figures can still find their row, so
don't call this data anonymous. The Worker adds the month received, reads no address, has logging
off and deletes rows within 12 months. Cloudflare's database backups keep them up to 30 days
longer (7 on the free plan). GitHub, which serves the site, and Cloudflare, which runs the
Worker, both see visitors' IP addresses, as any host does. Anyone can post made-up rows, so treat
the figures as indicative.

### Links to another device

No copy is uploaded until someone presses "Open on another device" and then "Make the link". The
browser encrypts the recap (first names, counts, dates, time zone, top emoji and words) with a
new AES-GCM key, and the Worker keeps the result for up to 12 months (backups as above). If the
device still has the chat's messages, they go too, compressed and encrypted the same way, unless
you untick the box. The copy then also holds both account numbers. The other device can recount
the recap from them, including figures added since, with no login, and saving it there keeps the
messages there too.

The key is the part of the link after `#`. It is never sent to the Worker, so the Worker cannot
read any of it.

> [!WARNING]
> **Anyone who has such a link can read the whole chat and delete the copy.**

<details>
<summary><b>Deleting copies, logout and shared computers</b></summary>

- You can delete the copy from the device that made the link while the recap is saved there, or
  from a device that opened it until you leave the page.
- Deleting a saved recap deletes its copy, if the server can be reached. If the recap goes another
  way (a 13th pushes it out, a new version drops it, or you clear site data), the copy stays up
  for up to 12 months, and only someone with the link can delete it.
- After logout, or once the app finds that Telegram has ended the login, a stored link that
  carries messages is cut down to one that can delete the copy but not open it, so the next person
  at that browser can't take it. The link itself keeps working.
- If a login expires after a week of disuse, the messages and any stored link stay, so whoever
  uses that browser can still read the whole chat.
- A recap arriving by link is checked field by field and saved only when you tap. Its messages
  replace ones read on the device only if they are newer, and are never the base for a later read.
- Browser history may keep the whole link. On a shared computer, delete the online copy.

</details>

This protects against a leaked database, not against a changed website: whoever can publish the
site can read anything it handles.

### What stays on your device

**Finished recaps** (up to 12) in localStorage: first names, counts, dates, top emoji, each
person's most used and drawn-out words. No messages. A link you made is stored with its recap,
key included. Anyone using the same browser can open them; delete them under "My recaps". There
are no cookies, and nothing is logged.

**Messages**, only in builds with `VITE_KEEP_MESSAGES=1` such as the published one: the text,
time, sender and kind of each message of the year, and of the last one before it, in IndexedDB,
compressed and encrypted with AES-GCM under a key the browser won't export. They are not plain
text on disk, but the same browser stores the key, so someone with a copy of the browser profile
has both, and anyone who can run a script on the site's address can use the key and the login.
Not encrypted beside them: both account numbers, the friend's first name, the year, the time of
the first message and the time zone.

<details>
<summary><b>When stored messages are kept and deleted</b></summary>

- Kept only for saved recaps. Logging out or deleting the recap deletes them. If you end the
  login from Telegram instead, they are deleted only when the app next tries to use that login in
  this browser. On a device that got them by link and never logged in, delete the recap.
- The one-week expiry does not delete them.
- Never kept for a chat with auto-delete messages
  ([Telegram's API terms](https://core.telegram.org/api/terms) forbid it). When reading through a
  login, captions of view-once media are skipped.
- They let a new version add figures to old recaps on the next visit, without reading the chat
  again. A recount reads only newer messages, so a message edited or deleted in Telegram later
  stays in the copy as it was. Saved recaps with no copy are dropped when a new figure appears,
  and a figure needing data the copy lacks, such as reactions, would need a full read.

</details>

Safari deletes a site's storage after
[seven days of Safari use](https://webkit.org/tracking-prevention/) without a tap on it, unless
the site is on the home screen, so there only a link lasts.

### The login

The login is kept in localStorage so the next recap needs no code: the session key, the account
number and the first name, but no contacts or chats.

> [!WARNING]
> **That key is the whole account.** Anyone using the same browser, and any script served from the
> same address, can use it, so put nothing you don't trust on that address.

- "Log out" removes it from the device first, then ends it at Telegram. If that fails, the
  page tells you to end it under Settings > Devices.
- A login unused for 7 days is ended the next time the site is opened.
- Clearing site data, closing a private window, or Safari's own deletion after seven days of use
  without a visit ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/))
  removes the key without logging out. You can always end the session in Telegram under
  Settings > Devices.
- If the browser will not store it, the login lives in memory and ends when you go back to the
  start or after 15 idle minutes. Closing the tab may leave it open at Telegram.
- Where the browser supports Web Locks, one tab at a time uses it, because Telegram ends a key
  that arrives over two connections at once ([errors](https://core.telegram.org/api/errors)).

While logged in, the app lists your chats, asks for Telegram's most-messaged ranking and reads
each chat you pick. If you search, it reads your contact list and sends what you typed to
Telegram's search. For a QR login it also takes what Telegram sends unasked, which is how a scan
is announced; the library keeps no update state and the app reads none of the rest.

### Other protections

- The built page has a Content-Security-Policy that allows its own origin, the five
  `wss://*.web.telegram.org` hosts and WebAssembly (the Telegram library's ciphers). The public
  build also allows the Worker's address.
- The page refuses to run inside a frame.
- Top words stay covered until you press "Show the words", and always while the friend's name is
  hidden or replaced.

## How the numbers are counted

<details>
<summary><b>Definitions of every figure</b></summary>

- Days, months and hours are local to the chosen time zone.
- A call counts as a message. Other service messages don't.
- A new conversation starts after 6 hours or more of silence. One already running at midnight on
  1 January is not counted as a start.
- Reply time is the median, within a conversation, from the other person's last message to your
  first answer.
- Latest night: of the messages sent from 00:00 to 04:59, the one latest in the night.
- Emoji: skin tones are counted separately; spellings with and without the variation selector are
  merged.
- Words: at least 3 letters. Links, mentions, numbers and English, Russian and Kazakh stop words
  are left out. Capitals are ignored and ё counts as е. Each person's five most used words are
  listed, if said 3 times or more. Forwarded messages don't count towards anyone's words.
- Scripts written without spaces (Japanese, Chinese, Thai and the like) give no words, since a
  "word" there could be a whole sentence.
- A word with three or more of the same letter in a row ("EMAAAA") is counted with its plain
  spelling, picked by what the chat itself uses, and also as "drawn out". Typed laughter is
  counted separately.
- Own word: said at least 5 times by one of you and never by the other.
- Shout: a message with 3 or more capital letters and no small ones. Question: a message with a
  question mark. In a row: the most messages one of you sent before the other spoke, within a
  conversation. Night: messages from 00:00 to 04:59.
- Longest silence: the longest gap between two messages of the year.
- Voice minutes cover voice messages only, not round videos or calls.
- The cover gives the pair one Japanese word, and "You two" gives each of you a habit, from
  plain counts against fixed thresholds ([`traits.ts`](packages/core/src/traits.ts)). A habit
  goes only to whoever does that thing more.

A card is hidden when there is too little data for it; the thresholds are in
[`cards.ts`](packages/core/src/cards.ts).

</details>

## Run it

You need Node 24 or later and pnpm 9.15.

```sh
pnpm install --frozen-lockfile
pnpm --filter @bestie/web dev       # development server; the demo works straight away
pnpm --filter @bestie/web build     # static site in apps/web/dist
pnpm --filter @bestie/web preview   # serve it on http://localhost:4173

pnpm check                          # type check, lint, unit tests
pnpm --filter @bestie/web exec playwright install chromium webkit   # once
pnpm e2e                            # build, then Chromium and WebKit at 360x800 and 390x844
```

`.npmrc` turns off dependency install scripts.

### Logging in with a real account

1. Create an app at <https://my.telegram.org> ("API development tools").
2. Put its two values in `apps/web/.env.local` as `VITE_TG_API_ID` and `VITE_TG_API_HASH`.
   Git ignores the file.
3. Run `build` and `preview`, then open <http://localhost:4173> on the same computer.

Use the built site, because only it has the Content-Security-Policy. A phone needs HTTPS:
browsers offer no encryption functions to a plain `http://` page other than localhost.

### Environment variables

The demo needs none. `.env.example` lists them.

| Variable | Effect |
|---|---|
| `VITE_TG_API_ID`, `VITE_TG_API_HASH` | Needed for login. Anyone can read them from the built site; a browser-only app cannot hide them. |
| `VITE_SHARE_NUMBERS=1` | Sends rounded totals, offers links to other devices and tells the user about both. |
| `VITE_STATS_ORIGIN` | The Worker's address, if it differs from the site's. |
| `VITE_KEEP_MESSAGES=1` | Keeps the messages read, encrypted, on the user's device. |

The `pages:build` script sets the last three, so leave them out of `.env.local`. The bot
variables in `.env.example` are for a bot that has not been built.

## Code layout

```
packages/core     statistics and the demo chat; no network, no DOM
apps/web          Vite + React app, built to static files
apps/web/worker   the Cloudflare Worker
design/mockups    design sketches and the source art
SPEC.md           the original brief
```

Cards are SVG built in `apps/web/src/cards`, so the screen and the exported PNG cannot differ.
An SVG image can't load page fonts, so lettering is drawn as outlines; emoji and scripts other
than Latin and Russian or Kazakh Cyrillic use the device's font. `glyphs.ts` and `prints.ts` are
generated by the scripts in `apps/web/scripts`. To use your own picture for a print, save it as
`design/mockups/art-src/own-<name>.jpg` or `.png`, named after an entry in `PRINTS`, and rerun
`build_art.py`. An exported PNG is large, about 2.5 to 4 MB, because of the paper grain.

## Deploying

The site is static files on GitHub Pages. A small Cloudflare Worker with a D1 database takes the
totals and holds the encrypted copies. The Worker serves no pages; other paths on it redirect to
the site.

To deploy your own copy, first change what points at this one:

- `SITE` in `apps/web/wrangler.jsonc`: the Worker accepts requests only with this site's
  `Origin` header. Browsers set it honestly; other clients can fake it.
- `database_id` in the same file: use the id that `wrangler d1 create` prints.
- `VITE_STATS_ORIGIN`: set it when running `pages:build`, or change the default in
  `apps/web/package.json`.
- `PAGES_BASE`: set it if your site isn't served from `/bestie-recap/`.

<details>
<summary><b>The Worker: commands, upgrades and limits</b></summary>

Run these in `apps/web`:

```sh
pnpm exec wrangler login                          # opens a browser
pnpm exec wrangler d1 create bestie-recap-stats   # first time only
pnpm cf:db                                        # creates missing tables
pnpm cf:deploy
```

`pnpm cf:dev` runs it on your computer with a local database. To read the totals:

```sh
pnpm exec wrangler d1 execute bestie-recap-stats --remote --command "SELECT * FROM totals"
```

A database made by an earlier version needs `worker/add-columns.sql` or `add-parts.sql` run
before the new Worker is deployed; each file says when.

Cloudflare's free plan allows 500 MB per database and 100,000 written rows a day. Copies are
capped at 1,000 a month, the recap in each at 32 KB and its messages at about 6 MB compressed.
All messages together are capped at 1,200 pieces of up to 250 KB (about 1,200 small chats, or 60
to 80 chats of 100,000 messages); past that a link carries the recap only. The Worker checks no
addresses, so anyone can post made-up rows or copies up to these caps and use up the room for
messages.

</details>

<details>
<summary><b>Publishing the site</b></summary>

It is served from the `gh-pages` branch, which holds only built files. The source is on `main`.
To publish a change:

```sh
pnpm --filter @bestie/web pages:build      # into apps/web/dist-pages, with your .env.local keys
git clone -b gh-pages https://github.com/treoa/bestie-recap.git ../bestie-recap-pages  # once
rsync -a --delete --exclude .git apps/web/dist-pages/ ../bestie-recap-pages/
touch ../bestie-recap-pages/.nojekyll      # or Pages runs the files through Jekyll
git -C ../bestie-recap-pages add -A
git -C ../bestie-recap-pages commit -m Publish
git -C ../bestie-recap-pages push
```

Commit emails are public here, so set `git config user.email` in that clone to your GitHub
noreply address before committing.

`pages:build` points the site at the Worker. Set `VITE_SHARE_NUMBERS=` and `VITE_STATS_ORIGIN=`
(both empty) to build a copy that sends nothing and offers no links.

</details>

<details>
<summary><b>Moving to an address of its own</b></summary>

A shared address lets every other page on it reach the login, so the app should have its own. A
free GitHub organisation gives one, `<name>.github.io`, served from a public repository of that name
([how](https://docs.github.com/en/organizations/collaborating-with-groups-in-organizations/creating-a-new-organization-from-scratch)):
build with `PAGES_BASE=/`, publish the built files there, set `SITE` in `wrangler.jsonc` and
deploy the Worker. Replace the old site with a page that deletes `bestie-recap-login`,
`bestie-recap` and `bestie-recap-old` from localStorage and the `bestie-recap-messages` database,
then links to the new one. A plain redirect would leave all of them behind. Saved logins and recaps don't move
with it: everyone logs in once more.

</details>

### Weak points of this hosting

- GitHub Pages can't send our headers, so there is no `frame-ancestors`. Only the check in
  `main.tsx` stops the page being framed.
- Every page on `treo.is-a.dev` is one origin. A script on any of them could read the saved
  recaps, **take a kept login and with it the whole Telegram account**, and tamper with the app.
  Put no third-party script on any of them.
- GitHub says Pages shouldn't be used for sending passwords or card numbers.
- `is-a.dev` owns the domain and can change or withdraw a name.

## Limitations

- Tested in Playwright's Chromium and WebKit on macOS. Not yet on a real phone, in real Safari or
  in Telegram's in-app browser.
- Login, counting and logout have been tried on real accounts. QR login has only been tried
  against a stand-in, and the export-file path only against files built from Telegram Desktop's
  source.
- Links to another device have been tried between two browser profiles, not yet two real devices.
- Sharing needs HTTPS. Over plain HTTP the button saves the image instead.
- The Telegram library repeats a request that a stalled connection left unanswered, sign-in
  included, so a poor network can deliver two login codes. Use the newest.
- The Kazakh stop word list has not been reviewed by a native reader.
- There is no separate privacy page, there has been no full security review, and the companion
  bot in the spec is not built.

## Credits

Telegram access is through [mtcute](https://mtcute.dev). The lettering is TikTok Sans and Dela
Gothic One, both under the SIL Open Font License
([TikTok Sans](apps/web/public/tiktoksans-OFL.txt), [Dela Gothic One](apps/web/public/dela-OFL.txt)).
The prints are public-domain Japanese woodblocks from the Metropolitan Museum of Art and the Art
Institute of Chicago, listed in [`art-credits.txt`](apps/web/public/art-credits.txt).
