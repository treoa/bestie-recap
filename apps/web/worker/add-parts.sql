-- Only for databases created before copies could include messages: run this once, then
-- schema.sql to add the parts table. New databases only need schema.sql; running this there
-- fails without changes.
ALTER TABLE recaps ADD COLUMN pieces INTEGER NOT NULL DEFAULT 0;
