BEGIN;
CREATE TABLE IF NOT EXISTS migration(version int PRIMARY KEY);
DO $$ BEGIN
IF NOT EXISTS(SELECT FROM migration WHERE version=2) THEN
ALTER TABLE decision ADD CONSTRAINT positive_version CHECK(version>0), ADD CONSTRAINT actor_check CHECK(actor IN ('observer','director'));
INSERT INTO migration VALUES(2);
END IF;
END $$;
CREATE OR REPLACE FUNCTION immutable_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Append only journal'; END $$;
DROP TRIGGER IF EXISTS protect ON decision;
CREATE TRIGGER protect BEFORE UPDATE OR DELETE ON decision FOR EACH ROW EXECUTE FUNCTION immutable_event();
COMMIT;