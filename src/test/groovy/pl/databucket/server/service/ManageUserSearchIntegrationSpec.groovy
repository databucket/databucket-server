package pl.databucket.server.service

import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.context.annotation.Import
import org.springframework.test.context.ActiveProfiles
import org.springframework.transaction.annotation.Transactional
import pl.databucket.server.configuration.TestSecurityConfig
import pl.databucket.server.entity.User
import pl.databucket.server.repository.UserRepository
import spock.lang.Specification
import spock.lang.Unroll

/**
 * The search of users in Management (Ctrl+K) against H2: the query of UserRepository.searchActive.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.NONE)
@ActiveProfiles("test")
@Import(TestSecurityConfig)
@Transactional
class ManageUserSearchIntegrationSpec extends Specification {

    @Autowired
    UserRepository userRepository

    // made here with the real repository: the test context has no mail sender, which the bean needs
    ManageUserService manageUserService

    def setup() {
        manageUserService = new ManageUserService()
        def field = ManageUserService.getDeclaredField("userRepository")
        field.accessible = true
        field.set(manageUserService, userRepository)
        [["qs-anna", "anna@qs.test", false], ["qs-joanna", "jo@qs.test", false], ["qs-bob", "bob.anna@qs.test", false],
         ["qs-anna-old", "old@qs.test", true], ["qs-100%", "percent@qs.test", false], ["qs-a_b", "under@qs.test", false],
         ["qs-axb", "x@qs.test", false]].each { name, email, deleted ->
            userRepository.save(new User(username: name, email: email, password: "x", enabled: true, deleted: deleted))
        }
    }

    def "should find the users by a part of the name or the email, the names starting with it first, not the deleted ones"() {
        when:
        def found = manageUserService.searchUsers("  QS-ANNA ", 8)

        then: "the text trimmed, case ignored; qs-anna-old is deleted"
        found*.username == ["qs-anna"]

        when:
        found = manageUserService.searchUsers("anna", 8)

        then: "by the name and by the email; none starts with \"anna\", so by the name"
        found*.username == ["qs-anna", "qs-bob", "qs-joanna"]
        found[0].email() == "anna@qs.test"
        found[0].id() > 0
    }

    def "should put the names starting with the text first"() {
        expect:
        manageUserService.searchUsers("qs-a", 8)*.username.take(3) as Set == ["qs-a_b", "qs-anna", "qs-axb"] as Set
        manageUserService.searchUsers("qs-jo", 8)*.username == ["qs-joanna"]
    }

    @Unroll
    def "should take #text literally, not as a pattern"() {
        expect:
        manageUserService.searchUsers(text, 8)*.username == expected

        where:
        text  | expected
        "0%"  | ["qs-100%"]
        "a_b" | ["qs-a_b"]
        "%"   | ["qs-100%"]
    }

    def "should give at most the limit, from 1 to the maximum; a blank text finds nobody"() {
        expect:
        manageUserService.searchUsers("qs-", 2).size() == 2
        manageUserService.searchUsers("qs-", 0).size() == 1
        manageUserService.searchUsers("qs-", 1000).size() == 6
        manageUserService.searchUsers("  ", 8).isEmpty()
        manageUserService.searchUsers(null, 8).isEmpty()
    }
}
