-- Rounded totals, one row per new recap.
CREATE TABLE IF NOT EXISTS totals (
  month TEXT NOT NULL,
  year INTEGER NOT NULL,
  messages INTEGER NOT NULL,
  activeDays INTEGER NOT NULL,
  streakDays INTEGER NOT NULL,
  conversations INTEGER NOT NULL,
  replySeconds INTEGER,
  voiceMessages INTEGER NOT NULL,
  photos INTEGER NOT NULL,
  stickers INTEGER NOT NULL,
  voiceSeconds INTEGER,
  busiestDayMessages INTEGER,
  longestSilenceHours INTEGER,
  nightMessages INTEGER,
  laughs INTEGER,
  shouts INTEGER,
  questions INTEGER,
  busiestHour INTEGER,
  busiestWeekday INTEGER,
  busiestMonth INTEGER
);
CREATE INDEX IF NOT EXISTS totals_month ON totals (month);
-- Requests per month, used to cap inserts. The 'pieces' key holds the total number of
-- message chunks reserved by all copies.
CREATE TABLE IF NOT EXISTS months (month TEXT PRIMARY KEY, posts INTEGER NOT NULL);
-- Encrypted recaps for opening on another device; the server never has the key.
-- `eraser` is a hash of the secret needed to delete the row.
CREATE TABLE IF NOT EXISTS recaps (
  id TEXT PRIMARY KEY,
  month TEXT NOT NULL,
  sealed TEXT NOT NULL,
  eraser TEXT NOT NULL,
  -- Number of message chunks.
  pieces INTEGER NOT NULL DEFAULT 0
);
-- The message chunks, encrypted with the same key.
CREATE TABLE IF NOT EXISTS parts (
  id TEXT NOT NULL,
  n INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (id, n)
);
CREATE INDEX IF NOT EXISTS recaps_month ON recaps (month);
