-- Rounded totals: one row for each newly counted recap.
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
-- Posts received each month, which caps how many rows one can add, and under 'pieces' the
-- pieces that all copies have announced.
CREATE TABLE IF NOT EXISTS months (month TEXT PRIMARY KEY, posts INTEGER NOT NULL);
-- A recap someone asked to open on another device, locked with a key this server never sees.
-- `eraser` is a hash of what proves the right to delete it.
CREATE TABLE IF NOT EXISTS recaps (
  id TEXT PRIMARY KEY,
  month TEXT NOT NULL,
  sealed TEXT NOT NULL,
  eraser TEXT NOT NULL,
  -- How many pieces of messages go with it.
  pieces INTEGER NOT NULL DEFAULT 0
);
-- Those pieces, locked with the same key.
CREATE TABLE IF NOT EXISTS parts (
  id TEXT NOT NULL,
  n INTEGER NOT NULL,
  data TEXT NOT NULL,
  PRIMARY KEY (id, n)
);
CREATE INDEX IF NOT EXISTS recaps_month ON recaps (month);
