-- Run once on a database made before messages could go with a copy, then schema.sql, which
-- adds the table for them. A new database needs only schema.sql, and running this on it
-- fails without changing anything.
ALTER TABLE recaps ADD COLUMN pieces INTEGER NOT NULL DEFAULT 0;
