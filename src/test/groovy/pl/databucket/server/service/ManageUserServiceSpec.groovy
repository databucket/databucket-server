package pl.databucket.server.service

import pl.databucket.server.configuration.AppProperties
import pl.databucket.server.dto.ManageUserDtoRequest
import pl.databucket.server.dto.ResetPasswordDtoRequest
import pl.databucket.server.entity.Project
import pl.databucket.server.entity.Role
import pl.databucket.server.entity.User
import pl.databucket.server.exception.DeletedUserNameException
import pl.databucket.server.exception.ItemAlreadyExistsException
import pl.databucket.server.exception.ItemAlreadyUsedException
import org.springframework.jdbc.core.RowMapper
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.crypto.password.PasswordEncoder
import pl.databucket.server.repository.ProjectRepository
import pl.databucket.server.repository.RoleRepository
import pl.databucket.server.repository.UserRepository
import org.springframework.security.authentication.AccountExpiredException
import pl.databucket.server.security.TokenProvider
import pl.databucket.server.service.mail.MailSenderService
import spock.lang.Specification
import spock.lang.Subject
import spock.lang.Unroll

import java.lang.reflect.Field

class ManageUserServiceSpec extends Specification {

    UserRepository userRepository = Mock()
    RoleRepository roleRepository = Mock()
    ProjectRepository projectRepository = Mock()
    ApiTokenService apiTokenService = Mock()

    @Subject
    ManageUserService manageUserService

    def setup() {
        manageUserService = new ManageUserService()
        setField(manageUserService, "userRepository", userRepository)
        setField(manageUserService, "roleRepository", roleRepository)
        setField(manageUserService, "projectRepository", projectRepository)
        setField(manageUserService, "apiTokenService", apiTokenService)
    }

    // ==================== getUsers Tests ====================

    def "should list the users with their top role and projects, loaded in one query"() {
        given: "a user with two roles (from before 3.12.0) and two projects"
        def member = new Role(); member.id = 3 as short; member.name = "MEMBER"
        def admin = new Role(); admin.id = 2 as short; admin.name = "ADMIN"
        def p1 = new Project(); p1.id = 10
        def p2 = new Project(); p2.id = 11
        def user = new User()
        user.id = 7; user.username = "anna"; user.email = "anna@example.com"; user.description = "QA"
        user.enabled = true; user.roles = [member, admin] as Set; user.projects = [p1, p2] as Set
        user.createdBy = "super"; user.modifiedBy = "admin"

        when:
        def users = manageUserService.getUsers()

        then:
        1 * userRepository.findAllWithProjectsAndRolesByDeletedFalseOrderById() >> [user]
        0 * userRepository.findAllByOrderById()
        users.size() == 1
        with(users[0]) {
            id == 7
            username == "anna"
            email == "anna@example.com"
            description == "QA"
            enabled
            rolesIds == [2 as short] as Set
            projectsIds == [10, 11] as Set
            createdBy == "super"
            modifiedBy == "admin"
        }
    }

    def "should list a user without roles and projects with null ids"() {
        given:
        def user = new User(); user.id = 8; user.username = "robot"; user.roles = [] as Set; user.projects = [] as Set

        when:
        def users = manageUserService.getUsers()

        then:
        1 * userRepository.findAllWithProjectsAndRolesByDeletedFalseOrderById() >> [user]
        users[0].rolesIds == null
        users[0].projectsIds == null
    }

    // ==================== createUser Tests ====================

    def "should refuse the name of #state user, saying #expected"() {
        given:
        def existing = new User(); existing.username = "john"; existing.deleted = deleted
        userRepository.findByUsername("john") >> existing

        when:
        manageUserService.createUser(new ManageUserDtoRequest(username: "john"))

        then:
        def e = thrown(ItemAlreadyExistsException)
        e.message.contains(expected)
        (e instanceof DeletedUserNameException) == deleted
        0 * userRepository.save(_)

        where:
        state       | deleted || expected
        "a deleted" | true    || "belongs to a deleted user and stays reserved"
        "an active" | false   || "name 'john' already exists"
    }

    def "should refuse to restore an active user"() {
        given:
        def existing = new User(); existing.username = "john"
        userRepository.findByUsername("john") >> existing

        when:
        manageUserService.createUser(new ManageUserDtoRequest(username: "john"), true)

        then:
        def e = thrown(ItemAlreadyExistsException)
        !(e instanceof DeletedUserNameException)
        0 * userRepository.save(_)
    }

    def "should restore a deleted user with the values of the request, the same row, tokens from before refused"() {
        given: "a deleted user"
        def john = user(7, "john")
        john.deleted = true; john.enabled = false; john.email = null; john.password = "random"
        john.projects = [] as Set; john.changePassword = false
        john.lastSendEmailTempPasswordDate = new Date(0)
        userRepository.findByUsername("john") >> john
        userRepository.existsByEmailIgnoreCase("john@example.com") >> false
        def member = new Role(); member.id = 3 as short; member.name = "MEMBER"
        roleRepository.findAllById([3 as short] as Set) >> [member]
        def project = new Project(); project.id = 10
        projectRepository.findAllByDeletedAndIdIn(false, [10] as Set) >> [project]
        def before = new Date()

        when: "it is created again with restore"
        def dto = manageUserService.createUser(new ManageUserDtoRequest(username: "john", email: "john@example.com",
                description: "back", enabled: true, rolesIds: [3 as short] as Set, projectsIds: [10] as Set), true)

        then: "the same user is saved, undeleted, with the new values"
        1 * userRepository.save(john) >> john
        0 * userRepository.save({ it != john })
        dto.id == 7
        !john.deleted
        john.enabled
        john.email == "john@example.com"
        john.description == "back"
        john.roles == [member] as Set
        john.projects == [project] as Set

        and: "the password stays the random one and must be changed, tokens from before the restore are refused"
        john.password == "random"
        john.changePassword
        john.lastSendEmailTempPasswordDate == null
        john.tokensValidFrom != null && !john.tokensValidFrom.before(before)
    }

    def "should refuse to restore a deleted user with an email in use"() {
        given:
        def john = user(7, "john")
        john.deleted = true
        userRepository.findByUsername("john") >> john
        userRepository.existsByEmailIgnoreCase("anna@example.com") >> true

        when:
        manageUserService.createUser(new ManageUserDtoRequest(username: "john", email: "anna@example.com"), true)

        then:
        thrown(ItemAlreadyExistsException)
        john.deleted
        0 * userRepository.save(_)
    }

    def "should create a new user when restore is set but the name is free"() {
        given:
        userRepository.findByUsername("john") >> null

        when:
        def dto = manageUserService.createUser(new ManageUserDtoRequest(username: "john", enabled: true), true)

        then:
        1 * userRepository.save({ it.username == "john" && it.tokensValidFrom == null && !it.deleted }) >> { User u -> u }
        dto.username == "john"
    }

    def "should reject creating a user with an email already in use"() {
        given: "another user already has this email in a different case"
        userRepository.findByUsername("john") >> null
        userRepository.existsByEmailIgnoreCase("john@example.com") >> true

        when: "creating the user"
        manageUserService.createUser(new ManageUserDtoRequest(username: "john", email: " John@Example.com "))

        then: "the duplicate is rejected and nothing is saved"
        def e = thrown(ItemAlreadyExistsException)
        e.message.contains("email 'john@example.com'")
        0 * userRepository.save(_)
    }

    def "should store a new user's email normalized"() {
        given: "the email is free"
        userRepository.findByUsername("john") >> null
        userRepository.existsByEmailIgnoreCase("john@example.com") >> false

        when: "creating the user"
        manageUserService.createUser(new ManageUserDtoRequest(username: "john", email: " John@Example.com "))

        then: "the email is saved trimmed and lower-cased"
        1 * userRepository.save({ it.email == "john@example.com" }) >> { User u -> u }
    }

    def "should create users without email without checking uniqueness"() {
        given: "the username is free"
        userRepository.findByUsername("john") >> null

        when: "creating a user with a blank email"
        manageUserService.createUser(new ManageUserDtoRequest(username: "john", email: "  "))

        then: "no email lookup is made and the email is stored as null"
        0 * userRepository.existsByEmailIgnoreCase(_)
        1 * userRepository.save({ it.email == null }) >> { User u -> u }
    }

    // ==================== modifyUser Tests ====================

    def "should reject changing a user's email to one used by another user"() {
        given: "an existing user"
        def user = new User(id: 7, username: "john", email: "john@example.com")
        userRepository.findByUsername("john") >> user
        userRepository.existsByEmailIgnoreCaseAndIdNot("anna@example.com", 7) >> true

        when: "changing the email to another user's"
        manageUserService.modifyUser(new ManageUserDtoRequest(username: "john", email: "Anna@example.com"))

        then: "the change is rejected and the user is untouched"
        thrown(ItemAlreadyExistsException)
        user.email == "john@example.com"
        0 * userRepository.saveAndFlush(_)
    }

    @Unroll
    def "should allow keeping own email when given as '#email'"() {
        given: "an existing user"
        def user = new User(id: 7, username: "john", email: "john@example.com")
        user.lastSendEmailForgotPasswordLinkDate = new Date()
        userRepository.findByUsername("john") >> user
        userRepository.existsByEmailIgnoreCaseAndIdNot("john@example.com", 7) >> false

        when: "saving the user with the same email"
        manageUserService.modifyUser(new ManageUserDtoRequest(username: "john", email: email))

        then: "the email stays and the mail throttling dates are kept"
        1 * userRepository.saveAndFlush(user) >> user
        1 * apiTokenService.deleteTokensOutsideProjects()
        user.email == "john@example.com"
        user.lastSendEmailForgotPasswordLinkDate != null

        where:
        email << ["john@example.com", "John@Example.com", " john@example.com "]
    }

    // ==================== User.normalizeEmail Tests ====================

    @Unroll
    def "should normalize email '#input' to '#expected'"() {
        expect:
        User.normalizeEmail(input) == expected

        where:
        input                 || expected
        null                  || null
        ""                    || null
        "   "                 || null
        "John@Example.COM"    || "john@example.com"
        "  john@example.com " || "john@example.com"
    }

    // ==================== confirmation links ====================

    @Unroll
    def "should refuse a sign-up confirmation link that #reason"() {
        given:
        TokenProvider tokenProvider = Mock()
        setField(manageUserService, "jwtTokenUtil", tokenProvider)
        tokenProvider.isTokenExpired("link") >> expired
        tokenProvider.unpackFromJwts("link") >> "john@example.com"
        userRepository.findByEmailIgnoreCase("john@example.com") >> null

        when:
        manageUserService.signUpUserConfirmation("link")

        then:
        def e = thrown(AccountExpiredException)
        e.message == "The confirmation link is invalid or expired!"
        0 * userRepository.save(_)

        where:
        reason                          | expired
        "is expired or invalid"         | true
        "belongs to a removed user"     | false
    }

    @Unroll
    def "should refuse a forgot-password confirmation link that #reason"() {
        given:
        TokenProvider tokenProvider = Mock()
        setField(manageUserService, "jwtTokenUtil", tokenProvider)
        tokenProvider.isTokenExpired("link") >> expired
        tokenProvider.unpackFromJwts("link") >> "john@example.com"
        userRepository.findByEmailIgnoreCase("john@example.com") >> null

        when:
        manageUserService.resetAndSendPassword("link")

        then:
        thrown(AccountExpiredException)
        0 * userRepository.save(_)

        where:
        reason                          | expired
        "is expired or invalid"         | true
        "belongs to a removed user"     | false
    }

    def "should email a random temporary password that has to be changed"() {
        given:
        User user = new User(username: "john", email: "john@example.com", changePassword: false)
        TokenProvider tokenProvider = Stub() {
            isTokenExpired("link") >> false
            unpackFromJwts("link") >> "john@example.com"
        }
        MailSenderService mailSender = Mock()
        setField(manageUserService, "jwtTokenUtil", tokenProvider)
        setField(manageUserService, "mailSenderService", mailSender)
        setField(manageUserService, "appProperties", Stub(AppProperties))
        setField(manageUserService, "bcryptEncoder", Stub(PasswordEncoder) { encode(_) >> { String text -> "hash of " + text } })
        userRepository.findByEmailIgnoreCase("john@example.com") >> user
        String sent = null

        when:
        manageUserService.resetAndSendPassword("link")

        then:
        1 * mailSender.sendNewPassword(user, _, _) >> { User to, String password, String from -> sent = password }
        1 * userRepository.save(user)
        sent ==~ /[A-Za-z2-9&&[^lIO]]{16}/
        user.password == "hash of " + sent
        user.changePassword
    }

    def "should generate a different password each time"() {
        expect:
        (1..1000).collect { ManageUserService.randomPassword() }.toSet().size() == 1000
    }

    // ==================== resetPassword Tests ====================

    @Unroll
    def "should #result after a reset with changePassword = #changePassword"() {
        given:
        User user = new User(username: "robot", changePassword: before)
        userRepository.findByUsername("robot") >> user
        setField(manageUserService, "bcryptEncoder", Stub(PasswordEncoder) { encode("new-password") >> "encoded" })

        when:
        manageUserService.resetPassword(new ResetPasswordDtoRequest("robot", "new-password", changePassword))

        then:
        1 * userRepository.save(user)
        user.password == "encoded"
        user.changePassword == expected

        where:
        changePassword | before | expected | result
        null           | false  | true     | "force a change of the password"
        true           | false  | true     | "force a change of the password"
        false          | true   | false    | "let the password be used at once"
    }

    // ==================== deleteUser Tests ====================

    private NamedParameterJdbcTemplate signedInAs(String name) {
        NamedParameterJdbcTemplate jdbc = Mock()
        setField(manageUserService, "jdbcTemplate", jdbc)
        setField(manageUserService, "bcryptEncoder", Stub(PasswordEncoder) { encode(_) >> "hash" })
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(name, null, []))
        return jdbc
    }

    def cleanup() {
        SecurityContextHolder.clearContext()
    }

    private static User user(long id, String name) {
        def user = new User()
        user.id = id; user.username = name; user.email = name + "@example.com"; user.password = "old"
        user.enabled = true; user.projects = [new Project()] as Set; user.teams = [] as Set
        return user
    }

    def "should soft delete a user: disabled, without email, password, projects and links, the name kept"() {
        given:
        def jdbc = signedInAs("super")
        def john = user(7, "john")
        userRepository.findById(7L) >> Optional.of(john)
        jdbc.query(_ as String, _ as Map, _ as RowMapper) >> []

        when:
        manageUserService.deleteUser(7)

        then:
        john.deleted
        !john.enabled
        john.email == null
        john.password == "hash"
        john.projects.isEmpty()
        john.username == "john"
        1 * userRepository.saveAndFlush(john)
        1 * jdbc.update({ it.contains("buckets_users") }, [id: 7L])
        1 * jdbc.update({ it.contains("views_users") }, [id: 7L])
        1 * jdbc.update({ it.contains("groups_users") }, [id: 7L])
        1 * apiTokenService.deleteTokensOfUser(7L)
    }

    def "should refuse to delete a user that jobs run as, naming the jobs"() {
        given:
        def jdbc = signedInAs("super")
        userRepository.findById(7L) >> Optional.of(user(7, "john"))
        jdbc.query(_ as String, [name: "john"], _ as RowMapper) >> ["Job 'nightly' in the project 'DEMO'"]

        when:
        manageUserService.deleteUser(7)

        then:
        def e = thrown(ItemAlreadyUsedException)
        e.message.contains("Job 'nightly' in the project 'DEMO'")
        0 * userRepository.saveAndFlush(_)
        0 * jdbc.update(*_)
    }

    @Unroll
    def "should refuse to delete #reason"() {
        given:
        signedInAs("super")
        def found = user(7, name)
        found.deleted = deleted
        userRepository.findById(7L) >> Optional.of(found)

        when:
        manageUserService.deleteUser(7)

        then:
        thrown(IllegalArgumentException)
        0 * userRepository.saveAndFlush(_)

        where:
        reason                        | name    | deleted
        "the signed-in user"          | "super" | false
        "an already deleted user"     | "john"  | true
    }

    def "should not modify a deleted user"() {
        given:
        def john = user(7, "john")
        john.deleted = true
        userRepository.findByUsername("john") >> john
        def request = new ManageUserDtoRequest()
        request.username = "john"; request.enabled = true

        when:
        manageUserService.modifyUser(request)

        then:
        thrown(IllegalArgumentException)
        0 * userRepository.saveAndFlush(_)
    }

    private void setField(Object target, String fieldName, Object value) {
        Field field = target.class.getDeclaredField(fieldName)
        field.setAccessible(true)
        field.set(target, value)
    }
}
