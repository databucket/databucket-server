
CREATE OR REPLACE FUNCTION jsonb_merge(IN orig jsonb, IN delta jsonb) RETURNS jsonb AS '
select
	jsonb_object_agg(
		coalesce(keyOrig, keyDelta),
		case
			when valOrig isnull then valDelta
			when valDelta isnull then valOrig
			when (jsonb_typeof(valOrig) <> ''object'' or jsonb_typeof(valDelta) <> ''object'') then valDelta
			else jsonb_merge(valOrig, valDelta)
		end
	)
from jsonb_each(orig) e1(keyOrig, valOrig)
full join jsonb_each(delta) e2(keyDelta, valDelta) on keyOrig = keyDelta;
' LANGUAGE sql;


CREATE
OR REPLACE FUNCTION before_delete() RETURNS trigger AS '
DECLARE
    this_query text;
BEGIN
    EXECUTE format(''DELETE FROM "%s-h" WHERE data_id = %s'', TG_TABLE_NAME, OLD.data_id);
    RETURN OLD;
END;
' LANGUAGE plpgsql;


CREATE
OR REPLACE FUNCTION after_insert() RETURNS trigger AS '
DECLARE
    this_query text;
BEGIN
    EXECUTE format(''INSERT INTO "%s-h" (data_id, tag_id, reserved, properties, modified_by) VALUES (%s, %L::bigint, %L::boolean, %L, %L)'', TG_TABLE_NAME, NEW.data_id, NEW.tag_id, NEW.reserved, NEW.properties, NEW.created_by);
    RETURN NULL;
END;
' LANGUAGE plpgsql;


CREATE
OR REPLACE FUNCTION after_update() RETURNS trigger AS '
DECLARE
    this_query text;
	insert_changes boolean;
	tagId bigint;
	reserved boolean;
	properties text;
BEGIN
	insert_changes := false;
    tagId := null;
	IF ((OLD.tag_id is null) != (NEW.tag_id is null)) OR (OLD.tag_id != NEW.tag_id)  THEN
		tagId := NEW.tag_id;
        insert_changes := true;
    END IF;

    reserved = null;
    IF OLD.reserved != NEW.reserved THEN
		reserved := NEW.reserved;
        insert_changes := true;
    END IF;

    properties := null;
    IF (OLD.properties != NEW.properties) THEN
		properties := NEW.properties;
		insert_changes := true;
    END IF;

    IF insert_changes = true THEN
		EXECUTE format(''INSERT INTO "%s-h" (data_id, tag_id, reserved, properties, modified_by) VALUES (%s, %L::bigint, %L::boolean, %L::jsonb, %L)'', TG_TABLE_NAME, NEW.data_id, tagId, reserved, properties, NEW.modified_by);
    END IF;

    RETURN NULL;
END;
' LANGUAGE plpgsql;


-- The tag of a row exists: the check, the lock of the tag and the error of a foreign key to "tags", without the lock of
-- the whole table "tags" that creating or dropping a table with such a key takes. upgrade/4.5.1.sql has a copy.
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
