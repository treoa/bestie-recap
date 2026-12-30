# PROJECT: Bestie Recap (working name)

Save this brief as SPEC.md. Read it fully, write a short plan, then build it phase by phase.

## 1. Goal
A New Year style recap of a user's private Telegram chat with one friend ("bestie"). Mobile first, playful and easy to share.

- Part A, Recap Page: a standalone website. The user logs in to their own Telegram account in the browser, picks one friend and gets story cards for 2026.
- Part B, Companion Bot: a Telegram bot connected through Chat Automation (Secretary Mode). It counts new messages from the connection date and sends recaps inside Telegram.

Priority: Part A must be usable before 31 December 2026. Start Part B once Part A's demo mode works.

## 2. Rules that must not be broken
1. Never ask for a Telegram password or login code inside the bot or a Mini App. Login exists only on the standalone website.
2. The website must not be a Mini App, load the Mini App SDK or be embedded in one.
3. Use no AI or ML on Telegram data: no LLM calls, embeddings or training. Use plain statistics only.
4. In Part A, messages, phone number, code, password and session never leave the browser except to Telegram's own servers. No backend, analytics, third-party scripts, remote fonts or error trackers. Two exceptions were agreed on 29 December 2026 and widened since, both to our own Worker:
   - Rounded totals. Each newly counted recap sends rounded totals for the pair: no messages, words, emojis, names, identifiers, dates or per-person figures. They are kept for at most 12 months (database backups up to 30 days more). The intro and the screen after the count say so, and there is no box to tick. Opening a saved recap again sends nothing.
   - Another device. When someone asks to open a recap on another device, a copy of the finished recap (names, counts and dates, time zone, top emojis and words; with messages, also both account numbers) is encrypted in the browser and kept for at most 12 months (backups up to 30 days more). The key travels only in the part of the link after "#". Nothing is uploaded without that request. Since 30 December 2026, if the device still has the messages the recap was counted from, they go with the copy, encrypted with the same key, so the other device can count it again and show figures added later. Their box is ticked and can be cleared. The server cannot read any of it.
5. Never send messages, mark chats as read or change anything in the user's account. Read only.
6. State clearly in the intro: "Unofficial. Uses the Telegram API. Not affiliated with Telegram."
7. Do not use Telegram's logo, or "Telegram" in the app name.
8. Never commit secrets. Provide .env.example.
9. The bot must not link to the login page by default. Put that link behind RECAP_LINK_ENABLED=false until I have Telegram's answer.
10. Do not bypass rate limits or login protections.

## 3. Stack
- TypeScript strict, pnpm monorepo, Node LTS
- packages/core: pure statistics, no network code
- apps/web: Vite + React, static output
- apps/bot: grammY + PostgreSQL
- MTProto in the browser: @mtcute/web. Do not use GramJS, which is reported as archived.
- Tests: Vitest and Playwright

Check current official docs for every library and Telegram method before using it. Do not guess method names. If the docs contradict this brief, stop and tell me.

## 4. Shared data model (packages/core)
Normalized message:
- id
- timestamp (UTC)
- sender: "me" | "friend"
- kind: text | photo | video | voice | video_note | sticker | gif | file | call | other
- text (optional, in memory only)
- durationSeconds (optional)

Core takes messages, a period and an IANA time zone, and returns one RecapStats object. Process messages incrementally, without keeping all text in memory. Skip service messages, except calls.

Statistics:
- total messages, split by person
- messages per month, weekday and hour
- busiest day
- longest streak of consecutive local days with at least one message
- a new conversation starts after 6 hours of silence; count who starts more
- median reply time per person, within a conversation only
- latest-night message: the one closest to 05:00 local time, between 00:00 and 04:59
- top 5 emojis, overall and per person; handle skin tones and joined emojis correctly
- top word: Unicode-aware, minimum 3 letters, excluding stop words, links, mentions and numbers; stop words for English, Russian and Kazakh
- voice message count and total minutes
- sticker and photo counts
- date of the first message of the period

Handle empty chats, one-sided chats, very few messages, time zone changes and the year boundary. Hide a card when its data is too thin.

## 5. Part A: Recap Page
Flow:
1. Intro: value, privacy promise, unofficial notice, "Try demo", "Make my recap" and, once something is saved, "My recaps".
2. Phone number with country picker, or a QR code that a phone already logged in scans (added 30 December 2026).
3. Login code, with the delivery method shown, resend and expiry handling.
4. Two-step verification password, only if required.
5. Friend picker: private chats with real people only, with search. Exclude bots, groups, channels, Saved Messages and deleted accounts.
6. Loading: progress by month, with a Cancel button.
7. Full-screen story cards: tap or swipe, with a progress bar.
8. Share: PNG at 1080x1920 through the Web Share API, with download as fallback.
9. End: say what was saved and sent, and offer "Watch again", "Pick another chat" and "Log out".

Without logging in:
- A link on the first login step. The user exports one private chat from Telegram Desktop as machine-readable JSON and picks the file. It is read on the device and no connection to Telegram is opened.

Login details:
- Do not support sign-up. If the number has no account, explain and stop.
- If Telegram requires a login email setup, tell the user to finish it in the official app.
- Handle wrong code, expired code, wrong password, flood wait and data-center migration.
- Never log login inputs.

Session:
- Messages leave the device only inside an encrypted copy that somebody asks for (rule 4). A build with `VITE_KEEP_MESSAGES=1` keeps the messages it read, so that a recap can be counted again without reading the chat again (asked 30 December 2026; replaces "never store messages"). They are kept in IndexedDB, compressed and encrypted with a key the browser will not export. "Log out" and deleting the recap delete them, and so does a login that Telegram has ended, once the app next tries to use it. The 7-day expiry ends the login and leaves them, so saved recaps can still be counted again. A chat with a message set to delete itself is never kept (Telegram API terms 1.4). Never use sessionStorage.
- Keep the login on the device, so that another recap needs no code, also after a reload or another day (asked 30 December 2026; replaces "memory only"). Only the session key, account number and first name go to localStorage, never the library's own store, which would hold contacts. Leaving does not end it. "Log out" does, and takes it off the device before anything is sent; so do the 7-day expiry and Telegram. One tab at a time uses it, because Telegram ends a key used over two connections at once.
- A login unused for 7 days is ended the next time the site is opened. The 7 days was chosen while building and has not been confirmed.
- A login the browser will not store is ended on leaving and after 15 idle minutes.
- If the page closes early, logout may not happen. Tell users they can always remove it in Telegram > Settings > Devices.
- Users will switch to Telegram to read the code. Survive backgrounding and reconnect where possible.

Saved recaps (agreed 29 December 2026):
- A finished recap is kept in localStorage on the device: both first names and the counts, which include dates, top emojis and each person's most used and drawn-out words. Never messages. The user can delete each one or all.

Fetching:
- Go from newest to oldest, stop at 1 January 2026 in the user's time zone.
- Respect flood waits, show a friendly countdown and resume.
- Do not download media, except the two profile photos if available.

Security:
- Strict Content Security Policy that allows only our own origin and the Telegram endpoints actually needed. A copy served without a server of its own may also name that server's origin, if it uses it (rule 4).
- Pinned dependencies and lockfile, no source of remote code.
- api_id and api_hash will be visible in the browser bundle. Document this.

Demo mode:
- Works without login or network, using a generated chat between "Aida" and "Dana".
- Uses the same core code and cards as real mode.
- Clearly labelled as demo.

Design:
- Warm, festive New Year mood with an original visual identity.
- Test at 360x800 and 390x844, in Chrome, Safari and Telegram's In-App Browser.
- Support reduced motion, good contrast and long names.
- English first, with all strings ready for Russian and Kazakh.
- No message quotes on cards. The words are off on shared images unless the user turns them on.
- Let users replace the friend's name with a nickname or hide it.

## 6. Part B: Companion Bot
Setup flow:
1. /start explains what is counted, what is stored and for how long, and asks for explicit consent.
2. Ask for language and time zone (default Asia/Almaty).
3. Show steps to connect: Telegram Settings > Chat Automation, also reachable from the profile Edit screen on some versions. Recommend selecting only a few chats and turning off permissions the bot does not need.
4. Confirm automatically when the business_connection update arrives.

Behaviour:
- Request the update types: message, callback_query, business_connection, business_message, edited_business_message, deleted_business_messages.
- Tell the sides apart by comparing the sender ID with the connection owner's user ID.
- Process messages only if the connection is enabled and consent is active.
- Be idempotent: the same update must never be counted twice.
- Never reply or act in the user's private chats. Talk to the user only in the bot's own chat.
- Do not recount edits. Document that deletions do not reduce totals.
- State clearly that messages from before the connection are not included.
- Offer weekly, monthly and yearly recaps, using the same card designs.

Commands: /start, /recap, /chats, /settings, /pause, /privacy, /delete_my_data, /help

Data:
- Read text in memory to count emojis, then discard it. Never store or log message text.
- Store only counters, timestamps needed for streaks and reply times, minimal IDs and settings.
- Do not calculate top words in the bot.
- Encrypt user data at rest and keep the key separate from the database.
- /delete_my_data removes everything promptly and explains how to disconnect the bot.
- On disconnect, stop processing at once and offer deletion. Delete automatically after 30 days.
- Do not share message content with any third party.

Reliability:
- Verify the webhook secret token. Use a queue, retries and health checks.
- Telegram keeps undelivered updates for at most 24 hours, so alert on downtime.

## 7. Working with agents
Finish the shared types, sample data and folder structure first. Then use parallel agents with separate folders:
- Agent 1: packages/core and its tests
- Agent 2: login, friend picker and history fetching in apps/web
- Agent 3: cards, demo mode, image export and design in apps/web
- Agent 4: apps/bot and database
- Agent 5: independent reviewer for security, privacy and section 2, who does not write features

Only the lead agent changes shared types. Merge in small steps, with tests passing each time.

## 8. Phases
1. Monorepo, types, sample chat, core statistics and tests
2. Recap Page in demo mode, with cards and image export. STOP and show me.
3. Real login, friend picker, fetching and logout. STOP so I can test with my own account.
4. Security review, privacy page, deployment guide and launch of Part A
5. Bot: connection, counting, commands and deletion. STOP for my test.
6. Bot recaps, scheduling and deployment

If time is short, cut animations and extra cards, never privacy, logout or error handling.

## 9. What I will provide
- api_id and api_hash from my.telegram.org
- Bot token from @BotFather, with Secretary Mode turned on
- Domain and hosting
- Final name and contact email

Never ask me to paste a login code or password into this chat. I will do real logins myself in the browser. Use mocks in automated tests.

## 10. Done means
- Type check, lint, unit and end-to-end tests pass.
- Demo works offline after loading.
- A test proves the web app contacts only its own origin and Telegram.
- A test proves nothing sensitive is written to browser storage or logs, apart from the saved recaps and the login key that section 5 allows.
- After "Log out", the session is gone from Telegram > Settings > Devices and from the browser.
- Results for the sample chat match hand-checked numbers.
- Duplicate bot updates do not change totals.
- /delete_my_data leaves no user rows behind.
- README covers setup, environment variables, deployment, limits and the privacy design.

Start now: write the plan, list any blocking questions, then begin phase 1.
