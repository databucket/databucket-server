package pl.databucket.server.controller

import org.springframework.dao.PessimisticLockingFailureException
import org.springframework.http.HttpStatus
import pl.databucket.server.entity.DatasetImport
import pl.databucket.server.exception.ProjectNotEmptyException
import pl.databucket.server.service.DatasetService
import pl.databucket.server.service.ManageProjectService
import spock.lang.Specification
import spock.lang.Subject

class ManageProjectControllerSpec extends Specification {

    ManageProjectService manageProjectService = Mock()
    DatasetService datasetService = Mock()

    @Subject
    ManageProjectController controller = new ManageProjectController()

    def setup() {
        controller.manageProjectService = manageProjectService
        controller.datasetService = datasetService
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

    // ==================== dataset import ====================

    def "should import a dataset at once by default, answering with its rows"() {
        when:
        def response = controller.importDataset(5, "demo", false)

        then:
        1 * datasetService.importDataset(5, "demo") >> 3658
        0 * datasetService.startImport(*_)
        response.statusCode == HttpStatus.OK
        response.body == [rows: 3658]
    }

    def "should start a dataset import in the background, answering 202 with the import"() {
        given:
        def started = new DatasetImport(id: 7, projectId: 5, datasetName: "DEMO", state: DatasetImport.RUNNING, startedBy: "super")

        when:
        def response = controller.importDataset(5, "demo", true)

        then:
        1 * datasetService.startImport(5, "demo") >> started
        0 * datasetService.importDataset(*_)
        response.statusCode == HttpStatus.ACCEPTED
        response.body.id == 7
        response.body.state == "RUNNING"
        response.body.dataset == "DEMO"
    }

    def "should refuse a background import into a project that isn't empty or is being imported into"() {
        when:
        def response = controller.importDataset(5, "demo", true)

        then:
        1 * datasetService.startImport(5, "demo") >> { throw new ProjectNotEmptyException("A dataset is already being imported") }
        response.statusCode == HttpStatus.CONFLICT
        response.body.message == "A dataset is already being imported"
    }

    def "should give the state of a dataset import: #state"() {
        given:
        def found = new DatasetImport(id: 7, projectId: 5, state: state, rows: rows, message: message)

        when:
        def response = controller.getDatasetImport(5, 7L)

        then:
        1 * datasetService.getImport(5, 7L) >> found
        response.statusCode == HttpStatus.OK
        response.body.state == state
        response.body.rows == rows
        response.body.message == message

        where:
        state                  | rows | message
        DatasetImport.RUNNING  | null | null
        DatasetImport.DONE     | 3658 | null
        DatasetImport.FAILED   | null | "The project 'A' is not empty. Clear it before importing a dataset."
    }

    def "should answer 404 for a dataset import not in the project"() {
        when:
        def response = controller.getDatasetImport(5, 8L)

        then:
        1 * datasetService.getImport(5, 8L) >> null
        response.statusCode == HttpStatus.NOT_FOUND
    }
}
