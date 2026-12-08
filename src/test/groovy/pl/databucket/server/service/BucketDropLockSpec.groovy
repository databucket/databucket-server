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

    def "should take the advisory lock, then the bucket tables that still exist, data before history, and then tags"() {
        when:
        lock.lock([7L, 9L])

        then: "one drop at a time"
        1 * jdbc.execute({ it.startsWith("SELECT pg_advisory_xact_lock(") })

        then: "in the order a write to a bucket takes them, a table dropped already skipped"
        1 * jdbc.execute({ String sql ->
            def locks = sql.readLines().findAll { it.contains("LOCK TABLE") }*.trim()
            locks == ['BEGIN LOCK TABLE "x-bucket-7" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'BEGIN LOCK TABLE "x-bucket-7-h" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'BEGIN LOCK TABLE "x-bucket-9" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'BEGIN LOCK TABLE "x-bucket-9-h" IN ACCESS EXCLUSIVE MODE; EXCEPTION WHEN undefined_table THEN NULL; END;',
                      'LOCK TABLE tags IN ACCESS EXCLUSIVE MODE;'] &&
                    sql.startsWith('DO $$') && sql.endsWith('END $$')
        })
    }

    def "should lock only tags when there are no buckets"() {
        when:
        lock.lock([])

        then:
        1 * jdbc.execute({ it.startsWith("SELECT pg_advisory_xact_lock(") })

        then:
        1 * jdbc.execute({ String sql -> sql.readLines().findAll { it.contains("LOCK TABLE") }*.trim() == ['LOCK TABLE tags IN ACCESS EXCLUSIVE MODE;'] })
    }
}
