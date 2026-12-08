package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Collection;
import java.util.List;

/**
 * The locks of a transaction that drops bucket tables (deleting a bucket, clearing or deleting a project), taken
 * first, before anything else.
 * <p>
 * Every bucket table has a foreign key to "tags": dropping one needs an ACCESS EXCLUSIVE lock on "tags", and removing
 * rows of "tags" checks the foreign key in the bucket tables of all projects. A write to a bucket locks its table, then
 * its history table (the insert trigger) and then "tags" (the foreign key check). Without a fixed order these ended in
 * "deadlock detected":
 * <ul>
 * <li>two transactions that read "tags" before and then drop (two projects cleared at the same time);</li>
 * <li>a clear holding "tags" waiting for a row being added to one of its buckets, which waited for "tags";</li>
 * <li>a clear removing its tags (checked in a bucket table of another project) while the clear of that project held
 * the table and waited for "tags".</li>
 * </ul>
 * So: one such transaction at a time (a transaction-level advisory lock), then the bucket tables to drop (data before
 * history, as a write takes them), then "tags". A write to one of those buckets waits for the drop, or the drop for
 * the write.
 */
@Component
public class BucketDropLock {

    private static final long LOCK_KEY = 0x44424454L; // "DBDT"

    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;

    /**
     * A table already dropped (a bucket deleted while its project is cleared, or deleted before) is skipped. Checking
     * that beforehand (to_regclass) isn't enough: after waiting for the advisory lock, the session can still see a
     * table dropped in the meantime in its catalog cache, so LOCK TABLE itself, which reads the catalog again, decides.
     */
    public void lock(Collection<Long> bucketIds) {
        jdbcTemplate.getJdbcTemplate().execute("SELECT pg_advisory_xact_lock(" + LOCK_KEY + ")");
        StringBuilder sql = new StringBuilder("DO $$\nBEGIN\n");
        for (Long bucketId : bucketIds)
            for (String table : List.of(tableName(bucketId), historyTableName(bucketId)))
                sql.append("    BEGIN LOCK TABLE ").append(table)
                        .append(" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;\n");
        sql.append("    LOCK TABLE tags IN ACCESS EXCLUSIVE MODE;\nEND $$");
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
