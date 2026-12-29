-- Run once on a database made before 29 December 2026. A new one has these from
-- schema.sql, and running this on it fails without changing anything.
ALTER TABLE totals ADD COLUMN voiceSeconds INTEGER;
ALTER TABLE totals ADD COLUMN busiestDayMessages INTEGER;
ALTER TABLE totals ADD COLUMN longestSilenceHours INTEGER;
ALTER TABLE totals ADD COLUMN nightMessages INTEGER;
ALTER TABLE totals ADD COLUMN laughs INTEGER;
ALTER TABLE totals ADD COLUMN shouts INTEGER;
ALTER TABLE totals ADD COLUMN questions INTEGER;
ALTER TABLE totals ADD COLUMN busiestHour INTEGER;
ALTER TABLE totals ADD COLUMN busiestWeekday INTEGER;
ALTER TABLE totals ADD COLUMN busiestMonth INTEGER;
