package pl.databucket.server.service

import com.fasterxml.jackson.databind.ObjectMapper
import jakarta.validation.Validation
import org.slf4j.MDC
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.web.context.request.RequestContextHolder
import org.springframework.web.context.request.ServletRequestAttributes
import org.springframework.mock.web.MockHttpServletRequest
import pl.databucket.server.audit.AuditSource
import pl.databucket.server.entity.DatasetImport
import pl.databucket.server.entity.Project
import pl.databucket.server.entity.User
import pl.databucket.server.exception.ProjectNotEmptyException
import pl.databucket.server.logging.LogContext
import pl.databucket.server.repository.DatasetImportRepository
import pl.databucket.server.repository.ProjectRepository
import pl.databucket.server.security.CustomUserDetails
import spock.lang.Specification
import spock.lang.Subject
import spock.util.concurrent.PollingConditions

/**
 * The import of a dataset in the background (Management → Projects → Import dataset): the state kept in
 * dataset_imports, the work done as the signed-in user in the target project, with the request's audit source.
 */
class DatasetServiceImportSpec extends Specification {

    ProjectRepository projectRepository = Mock()
    ProjectContentService projectContentService = Mock()
    UserService userService = Mock()
    DatasetImporter datasetImporter = Mock()
    DatasetImportRepository datasetImportRepository = Mock()

    PollingConditions conditions = new PollingConditions(timeout: 5)

    // what the repository holds, by id
    Map<Long, DatasetImport> saved = [:]

    @Subject
    DatasetService service = new DatasetService()

    def setup() {
        service.objectMapper = new ObjectMapper().findAndRegisterModules()
        service.validator = Validation.buildDefaultValidatorFactory().validator
        service.projectRepository = projectRepository
        service.projectContentService = projectContentService
        service.userService = userService
        service.datasetImporter = datasetImporter
        service.datasetImportRepository = datasetImportRepository

        projectRepository.findByIdAndDeleted(5, false) >> new Project(id: 5, name: "Shop")
        userService.getCurrentUser() >> new User(username: "anna")
        datasetImportRepository.save(_) >> { DatasetImport i ->
            if (i.id == 0)
                i.id = 7
            saved[i.id] = copy(i)
            i
        }
        datasetImportRepository.findById(_) >> { Long id -> Optional.ofNullable(saved[id]) }

        def details = new CustomUserDetails("anna", "", [new SimpleGrantedAuthority("ROLE_SUPER")], true, true)
        details.projectId = 1
        SecurityContextHolder.context.authentication =
                new UsernamePasswordAuthenticationToken(details, "", details.authorities)
        def request = new MockHttpServletRequest()
        request.addHeader("Databucket-Client", "web")
        RequestContextHolder.requestAttributes = new ServletRequestAttributes(request)
        MDC.put(LogContext.REQUEST_ID, "req-1")
    }

    def cleanup() {
        service.stop()
        SecurityContextHolder.clearContext()
        RequestContextHolder.resetRequestAttributes()
        MDC.clear()
    }

    def "should answer RUNNING at once and import in the background as the user in the target project"() {
        given:
        Integer project = null
        String source = null
        String requestId = null
        datasetImporter.importDataset(_, _, 5) >> { args ->
            project = (SecurityContextHolder.context.authentication.principal as CustomUserDetails).projectId
            source = AuditSource.current()
            requestId = MDC.get(LogContext.REQUEST_ID)
            3658
        }
        projectContentService.isEmpty(5) >> true

        when:
        def started = service.startImport(5, "demo")

        then: "the answer doesn't wait for the import"
        started.id == 7
        started.state == DatasetImport.RUNNING
        started.datasetName == "DEMO"
        started.startedBy == "anna"
        1 * datasetImportRepository.deleteByProject(5)

        and: "the import ends as DONE with its rows"
        conditions.eventually {
            assert saved[7L].state == DatasetImport.DONE
            assert saved[7L].rows == 3658
            assert saved[7L].finishedAt != null
        }

        and: "it ran in the target project, as from the web application, with the request id in the log"
        project == 5
        source == "WEB"
        requestId == "req-1"

        and: "the context of the request stays as it was"
        (SecurityContextHolder.context.authentication.principal as CustomUserDetails).projectId == 1
    }

    def "should end as FAILED with the message when the import fails"() {
        given:
        projectContentService.isEmpty(5) >> true
        datasetImporter.importDataset(_, _, 5) >> { throw new ProjectNotEmptyException("Shop", "importing a dataset") }

        when:
        service.startImport(5, "demo")

        then:
        conditions.eventually {
            assert saved[7L].state == DatasetImport.FAILED
            assert saved[7L].message == "The project 'Shop' is not empty. Clear it before importing a dataset."
            assert saved[7L].rows == null
        }
    }

    def "should refuse to start while an import into the project is running"() {
        given:
        datasetImportRepository.existsByProjectIdAndStateAndStartedAtAfter(5, DatasetImport.RUNNING, _) >> true

        when:
        service.startImport(5, "demo")

        then:
        def e = thrown(ProjectNotEmptyException)
        e.message == "A dataset is already being imported into the project 'Shop'. Wait until it's done."
        0 * datasetImportRepository.save(_)
        0 * datasetImporter.importDataset(*_)
    }

    def "should refuse to start in a project that isn't empty"() {
        given:
        projectContentService.isEmpty(5) >> false

        when:
        service.startImport(5, "demo")

        then:
        thrown(ProjectNotEmptyException)
        0 * datasetImportRepository.save(_)
    }

    private static DatasetImport copy(DatasetImport i) {
        new DatasetImport(id: i.id, projectId: i.projectId, datasetName: i.datasetName, state: i.state, rows: i.rows,
                message: i.message, startedBy: i.startedBy, startedAt: i.startedAt, finishedAt: i.finishedAt)
    }
}
