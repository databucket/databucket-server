package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.List;
import java.util.stream.Collectors;

/**
 * The locks of a transaction that drops bucket tables (deleting a bucket, clearing or deleting a project), taken
 * first, before anything else: the tables to drop in the order of their ids, data before history, as a write to a
 * bucket takes them (the insert trigger writes the history).
 * <p>
 * Buckets created before 4.5.1 have a foreign key to "tags" until upgrade/4.5.1.sql is run. Dropping such a table
 * needs an ACCESS EXCLUSIVE lock on "tags", and removing rows of "tags" checks the key in the tables of all projects,
 * which ended in "deadlock detected":
 * <ul>
 * <li>two transactions that read "tags" before and then drop (two projects cleared at the same time);</li>
 * <li>a clear holding "tags" waiting for a row being added to one of its buckets, which waited for "tags";</li>
 * <li>a clear removing its tags (checked in a bucket table of another project) while the clear of that project held
 * the table and waited for "tags".</li>
 * </ul>
 * So while there is any such table: one drop at a time (a transaction-level advisory lock), and "tags" is locked after
 * the tables to drop, if one of them has the key. Without the keys "tags" isn't locked: such a lock waits for every
 * transaction that added a tag (an import of a dataset), and all reads of tags wait behind it.
 */
@Component
public class BucketDropLock {

    private static final long LOCK_KEY = 0x44424454L; // "DBDT"

    static final String TAG_KEYS = "SELECT 1 FROM pg_constraint WHERE contype = 'f' AND confrelid = to_regclass('tags')"
            + " AND conname = 'fk_tag_id'";

    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;

    /**
     * A table already dropped (a bucket deleted while its project is cleared, or deleted before) is skipped. Checking
     * that beforehand (to_regclass) isn't enough: after waiting for a lock, the session can still see a table dropped
     * in the meantime in its catalog cache, so LOCK TABLE itself, which reads the catalog again, decides.
     */
    public void lock(Collection<Long> bucketIds) {
        List<Long> ids = bucketIds.stream().sorted().toList();
        StringBuilder sql = new StringBuilder("DO $$\nBEGIN\n");
        sql.append("    IF EXISTS (").append(TAG_KEYS).append(") THEN PERFORM pg_advisory_xact_lock(")
                .append(LOCK_KEY).append("); END IF;\n");
        for (Long bucketId : ids)
            for (String table : List.of(tableName(bucketId), historyTableName(bucketId)))
                sql.append("    BEGIN LOCK TABLE ").append(table)
                        .append(" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;\n");
        if (!ids.isEmpty())
            sql.append("    IF EXISTS (").append(TAG_KEYS).append(" AND conrelid IN (")
                    .append(ids.stream().map(id -> "to_regclass('" + tableName(id) + "')").collect(Collectors.joining(", ")))
                    .append(")) THEN LOCK TABLE tags IN ACCESS EXCLUSIVE MODE; END IF;\n");
        sql.append("END $$");
        jdbcTemplate.getJdbcTemplate().execute(sql.toString());
    }

    // the table names are built from ids read from the database, never from the client
    static String tableName(long bucketId) {
        return "\"x-bucket-" + bucketId + "\"";
    }

    static String historyTableName(long bucketId) {
        return "\"x-bucket-" + bucketId + "-h\"";
    }
}
