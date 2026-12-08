package pl.databucket.server.controller

import org.springframework.dao.PessimisticLockingFailureException
import org.springframework.http.HttpStatus
import pl.databucket.server.service.ManageProjectService
import spock.lang.Specification
import spock.lang.Subject

class ManageProjectControllerSpec extends Specification {

    ManageProjectService manageProjectService = Mock()

    @Subject
    ManageProjectController controller = new ManageProjectController()

    def setup() {
        controller.manageProjectService = manageProjectService
    }

    def "should clear the project again when PostgreSQL picked it as the victim of a deadlock"() {
        when:
        def response = controller.clearProject(5)

        then:
        2 * manageProjectService.clearProject(5) >> { throw new PessimisticLockingFailureException("deadlock detected") }
        1 * manageProjectService.clearProject(5)
        response.statusCode == HttpStatus.NO_CONTENT
    }

    def "should delete the project again when PostgreSQL picked it as the victim of a deadlock"() {
        when:
        def response = controller.deleteProject(5)

        then:
        1 * manageProjectService.deleteProject(5) >> { throw new PessimisticLockingFailureException("deadlock detected") }
        1 * manageProjectService.deleteProject(5)
        response.statusCode == HttpStatus.NO_CONTENT
    }

    def "should give up after three deadlocks in a row"() {
        when:
        def response = controller.clearProject(5)

        then:
        3 * manageProjectService.clearProject(5) >> { throw new PessimisticLockingFailureException("deadlock detected") }
        response.statusCode.isError()
    }
}
