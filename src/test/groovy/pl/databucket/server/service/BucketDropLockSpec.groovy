package pl.databucket.server.service

import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import spock.lang.Specification
import spock.lang.Subject

class BucketDropLockSpec extends Specification {

    NamedParameterJdbcTemplate namedJdbc = Mock()
    JdbcTemplate jdbc = Mock()

    @Subject
    BucketDropLock lock = new BucketDropLock()

    def setup() {
        lock.jdbcTemplate = namedJdbc
        namedJdbc.getJdbcTemplate() >> jdbc
    }

    def "should lock the bucket tables by id, data before history, and tags only for a table with a foreign key to it"() {
        when:
        lock.lock([9L, 7L])

        then:
        1 * jdbc.execute({ String sql ->
            def lines = sql.readLines()*.trim()
            lines == ['DO $$', 'BEGIN',
                      "IF EXISTS (${BucketDropLock.TAG_KEYS}) THEN PERFORM pg_advisory_xact_lock(1145193556); END IF;",
                      'BEGIN LOCK TABLE "x-bucket-7" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'BEGIN LOCK TABLE "x-bucket-7-h" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'BEGIN LOCK TABLE "x-bucket-9" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'BEGIN LOCK TABLE "x-bucket-9-h" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      "IF EXISTS (${BucketDropLock.TAG_KEYS} AND conrelid IN (to_regclass('\"x-bucket-7\"'), to_regclass('\"x-bucket-9\"'))) " +
                              "THEN LOCK TABLE tags IN ACCESS EXCLUSIVE MODE; END IF;",
                      'END $$']*.toString()
        })
    }

    def "should lock no table when there are no buckets"() {
        when:
        lock.lock([])

        then:
        1 * jdbc.execute({ String sql -> !sql.contains("LOCK TABLE") && sql.contains("pg_advisory_xact_lock") })
    }
}
