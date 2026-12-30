-- Only for databases created before 29 December 2026; run it once. New databases already
-- have these columns from schema.sql, and running this there fails without changes.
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
