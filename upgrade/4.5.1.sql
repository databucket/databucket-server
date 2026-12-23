-- Upgrade of a Databucket database used by 4.5.0 (or older) to 4.5.1.
--
-- Until 4.5.0 every bucket table had a foreign key to the table "tags", which all projects share. Creating or
-- dropping such a table locks "tags" until the end of the transaction, so an import of a dataset made the other
-- projects wait. From 4.5.1 new buckets check the tag of a row with a trigger instead. This script does the same for
-- the buckets created before; without it everything works, but deleting one of them (or clearing its project) still
-- waits for a running import, and reading tags waits behind it.
--
--   psql -h <host> -U <user> -d <database> -f upgrade/4.5.1.sql
--
-- No data is changed or rewritten. Each bucket is changed in a transaction of its own, so Databucket may be running
-- (don't use psql --single-transaction). It can be run more than once.

\set ON_ERROR_STOP on

-- a copy of the function in schema.sql, for a script run before the first start of 4.5.1
CREATE
OR REPLACE FUNCTION check_tag() RETURNS trigger AS '
BEGIN
    PERFORM 1 FROM public.tags WHERE tag_id = NEW.tag_id FOR KEY SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION ''insert or update on table "%" violates the check of its tag'', TG_TABLE_NAME
            USING ERRCODE = ''foreign_key_violation'',
                  DETAIL = format(''Key (tag_id)=(%s) is not present in table "tags".'', NEW.tag_id);
    END IF;
    RETURN NEW;
END;
' LANGUAGE plpgsql;

DO $$
DECLARE
    bucket record;
    buckets integer := 0;
BEGIN
    FOR bucket IN SELECT c.conrelid::regclass::text AS data_table, c.conname, c.conrelid
                  FROM pg_constraint c
                  JOIN pg_class t ON t.oid = c.conrelid
                  WHERE c.contype = 'f'
                    AND c.confrelid = 'public.tags'::regclass
                    AND t.relname ~ '^x-bucket-[0-9]+$'
                  ORDER BY c.conrelid
    LOOP
        -- deleted in the meantime
        CONTINUE WHEN to_regclass(bucket.data_table) IS NULL;
        -- the table before "tags", as a write to the bucket locks them
        EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', bucket.data_table);
        IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = bucket.conrelid AND tgname = 'trigger_check_tag') THEN
            EXECUTE format('CREATE TRIGGER trigger_check_tag BEFORE INSERT OR UPDATE OF tag_id ON %s '
                           'FOR EACH ROW WHEN (NEW.tag_id IS NOT NULL) EXECUTE PROCEDURE check_tag()', bucket.data_table);
        END IF;
        EXECUTE format('ALTER TABLE %s DROP CONSTRAINT IF EXISTS %I', bucket.data_table, bucket.conname);
        COMMIT;
        buckets := buckets + 1;
    END LOOP;

    RAISE NOTICE 'Buckets upgraded: %', buckets;
END $$;
