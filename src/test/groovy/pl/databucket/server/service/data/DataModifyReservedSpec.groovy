package pl.databucket.server.service.data

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.transaction.PlatformTransactionManager
import pl.databucket.server.dto.DataModifyDTO
import pl.databucket.server.entity.Bucket
import pl.databucket.server.entity.User
import pl.databucket.server.service.data.filter.LogicFilter
import spock.lang.Specification
import spock.lang.Subject

/**
 * With skipReservedByOthers a modification leaves out the rows reserved by someone else (in use, e.g. by a test):
 * only free rows and the user's own ones change. Without it the rows change whoever reserved them (as before).
 */
class DataModifyReservedSpec extends Specification {

    NamedParameterJdbcTemplate jdbcTemplate = Mock()

    @Subject
    DataService dataService = new DataService(jdbcTemplate, Mock(PlatformTransactionManager))

    Bucket bucket = new Bucket(id: 7L, name: 'users', protectedData: false)

    User user = Stub(User) {
        isAdminUser() >> false
        getUsername() >> 'member1'
    }

    DataModifyDTO change(Boolean skip) {
        new DataModifyDTO(propertiesToSet: ['$.name': 'Ann'], skipReservedByOthers: skip)
    }

    def "with skipReservedByOthers only a free row or one reserved by the user is changed"() {
        given:
        String sql = null
        Map<String, Object> params = null
        def dto = change(true)

        when:
        int count = dataService.modifyData(user, bucket, Optional.of([42L]), dto, LogicFilter.of('member1', dto))

        then:
        1 * jdbcTemplate.update(_ as String, _ as Map) >> { String s, Map p -> sql = s; params = p; 0 }
        count == 0
        sql.contains('AND ((reserved = :rq1) OR (reserved_by = :rq1_1))')
        params.rq1 == false
        params.rq1_1 == 'member1'
    }

    def "rows reserved by someone else are left out of a deletion"() {
        given:
        String sql = null
        Map<String, Object> params = null

        when:
        dataService.deleteDataByIdsNotReservedByOthers(user, bucket, [42L, 43L])

        then:
        1 * jdbcTemplate.update(_ as String, _ as Map) >> { String s, Map p -> sql = s; params = p; 1 }
        sql.startsWith('DELETE')
        sql.contains('AND ((reserved = :rq1) OR (reserved_by = :rq1_1))')
        params.rq1_1 == 'member1'
    }

    def "without skipReservedByOthers the reservation doesn't limit the change"() {
        given:
        String sql = null
        def dto = change(flag)

        when:
        dataService.modifyData(user, bucket, Optional.of([42L]), dto, LogicFilter.of('member1', dto))

        then:
        1 * jdbcTemplate.update(_ as String, _ as Map) >> { String s, Map p -> sql = s; 1 }
        !sql.contains(' OR ')

        where:
        flag << [null, false]
    }
}
