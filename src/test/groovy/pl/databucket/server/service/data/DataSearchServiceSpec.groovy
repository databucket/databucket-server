package pl.databucket.server.service.data

import org.springframework.dao.DataIntegrityViolationException
import org.springframework.dao.QueryTimeoutException
import org.springframework.jdbc.UncategorizedSQLException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import pl.databucket.server.dto.DataDTO
import pl.databucket.server.entity.Bucket
import pl.databucket.server.entity.Tag
import pl.databucket.server.entity.User
import pl.databucket.server.repository.TagRepository
import pl.databucket.server.service.BucketService
import pl.databucket.server.service.UserService
import spock.lang.Specification
import spock.lang.Unroll

import java.sql.SQLException

/**
 * The search of a text in the data of all buckets (Ctrl+K): which buckets and rows are read, and the time limits.
 */
class DataSearchServiceSpec extends Specification {

    NamedParameterJdbcTemplate limited = Mock()
    DataService dataService = Mock()
    BucketService bucketService = Stub()
    TagRepository tagRepository = Stub()
    boolean admin = false
    List<Integer> timeouts = []
    long now = 0

    User user = Stub(User) {
        getId() >> 5L
        getUsername() >> 'ann'
        isAdminUser() >> { admin }
    }
    Bucket orders = new Bucket(id: 1L, name: 'orders')
    Bucket users = new Bucket(id: 2L, name: 'users')
    Bucket vault = new Bucket(id: 3L, name: 'vault', protectedData: true)

    DataSearchService service = new DataSearchService(Stub(JdbcTemplate), Stub(PlatformTransactionManager),
            Stub(UserService) { getCurrentUser() >> user }, bucketService, tagRepository, dataService) {
        @Override
        NamedParameterJdbcTemplate limitedTo(int seconds) {
            timeouts << seconds
            limited
        }
    }

    def setup() {
        service.nanoTime = { now }
    }

    static seconds(long s) { s * 1_000_000_000L }

    def "should give the number of rows and the first ones of each bucket with the text"() {
        given:
        bucketService.getAccessTreeBuckets(user) >> [orders, users]

        when:
        def result = service.search('  jan ')

        then: "one more than counted is asked for, to know whether there are more"
        1 * limited.queryForList({ it.contains('"x-bucket-1"') }, { Map p -> p.values().contains('%jan%') && p.values().contains(101) }, Long) >> [4L, 7L, 8L, 9L]
        1 * limited.queryForList({ it.contains('"x-bucket-2"') }, _ as Map, Long) >> []
        1 * dataService.getData(user, orders, [4L, 7L, 8L]) >> [7, 4, 8].collect { new DataDTO(id: it, properties: [name: 'jan' + it]) }
        0 * dataService._

        and:
        result.found().size() == 1
        with(result.found()[0]) {
            bucketId() == 1
            count() == 4
            !more()
            rows()*.id() == [4, 7, 8]
            rows()[0].properties() == [name: 'jan4']
        }
        result.notSearched() == []
    }

    def "should say that there are more rows than counted"() {
        given:
        bucketService.getAccessTreeBuckets(user) >> [orders]
        limited.queryForList(*_) >> (1L..101L).toList()
        dataService.getData(*_) >> []

        when:
        def found = service.search('jan').found()[0]

        then:
        found.count() == 100
        found.more()
    }

    @Unroll
    def "should read only the own rows of protected data: #own (admin: #isAdmin)"() {
        given:
        admin = isAdmin
        bucketService.getAccessTreeBuckets(user) >> [vault]

        when:
        service.search('jan')

        then:
        1 * limited.queryForList({ (it =~ /AND \(reserved_by = :rq0\)/).find() == own }, { Map p -> (p.rq0 == 'ann') == own }, Long) >> []

        where:
        isAdmin | own
        false   | true
        true    | false
    }

    def "should name the buckets there was no time to read and go on with the others"() {
        given:
        bucketService.getAccessTreeBuckets(user) >> [orders, users, vault]

        when:
        def result = service.search('jan')

        then:
        1 * limited.queryForList({ it.contains('"x-bucket-1"') }, _ as Map, Long) >> { now += seconds(3); throw new QueryTimeoutException('slow') }
        1 * limited.queryForList({ it.contains('"x-bucket-2"') }, _ as Map, Long) >> { now += seconds(5); [] }
        1 * limited.queryForList({ it.contains('"x-bucket-3"') }, _ as Map, Long) >> { now += seconds(2); throw new UncategorizedSQLException('t', 's', new SQLException('canceled', '57014')) }

        and: "a bucket has at most 3 s, the last one what is left of 10 s"
        timeouts == [3, 3, 2]
        result.notSearched() == [1L, 3L]
        result.found() == []
    }

    def "should not start reading a bucket when the time is over"() {
        given:
        bucketService.getAccessTreeBuckets(user) >> [orders, users]

        when:
        def result = service.search('jan')

        then:
        1 * limited.queryForList(*_) >> { now += seconds(10); [] }
        result.notSearched() == [2L]
    }

    def "should stop at the next bucket when the same user searches again"() {
        given:
        bucketService.getAccessTreeBuckets(user) >> [orders, users]
        def queries = []
        limited.queryForList(*_) >> { String sql, Map params, Class type ->
            queries << sql
            if (queries.size() == 1)
                service.search('janek')
            []
        }

        when:
        def result = service.search('jan')

        then: "orders, then both buckets of the newer search"
        queries.size() == 3
        result.notSearched() == [2L]
    }

    def "should pass on other database errors"() {
        given:
        bucketService.getAccessTreeBuckets(user) >> [orders]
        limited.queryForList(*_) >> { throw new DataIntegrityViolationException('x') }

        when:
        service.search('jan')

        then:
        thrown(DataIntegrityViolationException)
    }

    @Unroll
    def "should refuse the text #text"() {
        when:
        service.search(text)

        then:
        thrown(IllegalArgumentException)
        0 * limited._

        where:
        text << [null, '', ' ab ', 'x' * 201]
    }

    def "should look in the properties, users, id and tags, the text taken literally"() {
        given:
        tagRepository.findAllByDeletedOrderById(false) >> [new Tag(id: 11L, name: 'Is 100% ok'), new Tag(id: 12L, name: 'other')]
        bucketService.getAccessTreeBuckets(user) >> [orders]

        when:
        service.search('100%')

        then:
        1 * limited.queryForList({ it.contains('tag_id') && !it.contains('100') }, { Map p -> p.values().contains('%100\\%%') }, Long) >> []

        and:
        DataSearchService.searchLogic('1234', []).or*.keySet()*.first() == ['ilike'] * 4 + ['==']
        DataSearchService.searchLogic('12a', [3L]).or*.keySet()*.first() == ['ilike'] * 4 + ['in']
    }
}
