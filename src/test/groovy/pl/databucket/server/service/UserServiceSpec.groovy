package pl.databucket.server.service

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.Authentication
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContext
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.security.core.userdetails.UsernameNotFoundException
import org.springframework.security.crypto.password.PasswordEncoder
import pl.databucket.server.configuration.ApplicationConfiguration
import pl.databucket.server.configuration.Constants
import pl.databucket.server.dto.ChangePasswordDtoRequest
import pl.databucket.server.dto.UserDtoRequest
import pl.databucket.server.entity.Project
import pl.databucket.server.entity.Role
import pl.databucket.server.entity.Team
import pl.databucket.server.entity.User
import pl.databucket.server.exception.ItemNotFoundException
import pl.databucket.server.repository.ProjectRepository
import pl.databucket.server.repository.TeamRepository
import pl.databucket.server.repository.UserRepository
import pl.databucket.server.security.CustomUserDetails
import spock.lang.Specification
import spock.lang.Subject
import spock.lang.Unroll

import java.lang.reflect.Field

class UserServiceSpec extends Specification {

    UserRepository userRepository = Mock()
    ProjectRepository projectRepository = Mock()
    TeamRepository teamRepository = Mock()
    PasswordEncoder bcryptEncoder = Mock()
    TeamService teamService = Mock()

    @Subject
    UserService userService

    def setup() {
        userService = new UserService()
        setField(userService, "userRepository", userRepository)
        setField(userService, "projectRepository", projectRepository)
        setField(userService, "teamRepository", teamRepository)
        setField(userService, "bcryptEncoder", bcryptEncoder)
        setField(userService, "teamService", teamService)
        setField(userService, "modelMapper", new ApplicationConfiguration().modelMapper())
    }

    // ==================== loadUserByUsername Tests ====================

    def "should load user by username and create CustomUserDetails"() {
        given: "a user with roles exists"
        def adminRole = new Role(id: 1, name: "ADMIN")
        def memberRole = new Role(id: 2, name: "MEMBER")
        def user = new User(
                username: "john",
                password: "encoded-password",
                enabled: true,
                roles: [adminRole, memberRole] as Set
        )

        and: "repository returns the user"
        userRepository.findByUsername("john") >> user

        when: "loading user by username"
        def result = userService.loadUserByUsername("john")

        then: "CustomUserDetails is created correctly"
        result instanceof CustomUserDetails
        result.username == "john"
        result.password == "encoded-password"
        result.enabled == true
        result.authorities*.authority as Set == ["ROLE_ADMIN", "ROLE_MEMBER", "ROLE_ROBOT", "ROLE_AGENT"] as Set
    }

    def "should load superuser with correct flag"() {
        given: "a superuser exists (user with SUPER role)"
        def superRole = new Role(id: 1, name: Constants.ROLE_SUPER)
        def user = new User(
                username: "superuser",
                password: "pass",
                enabled: true,
                roles: [superRole] as Set
        )

        and: "repository returns the user"
        userRepository.findByUsername("superuser") >> user

        when: "loading superuser"
        def result = userService.loadUserByUsername("superuser")

        then: "superUser flag is set (computed from SUPER role)"
        result.superUser == true
        result.authorities.any { it.authority == "ROLE_SUPER" }
    }

    def "should handle disabled user"() {
        given: "a disabled user"
        def user = new User(
                username: "disabled-user",
                password: "pass",
                enabled: false,
                roles: [new Role(name: "MEMBER")] as Set
        )

        and: "repository returns the user"
        userRepository.findByUsername("disabled-user") >> user

        when: "loading disabled user"
        def result = userService.loadUserByUsername("disabled-user")

        then: "user is loaded but marked as disabled"
        result.enabled == false
    }

    // ==================== getUserByUsername Tests ====================

    def "should get user by username"() {
        given: "a user exists"
        def user = new User(username: "alice", email: "alice@example.com")

        and: "repository returns the user"
        userRepository.findByUsername("alice") >> user

        when: "getting user by username"
        def result = userService.getUserByUsername("alice")

        then: "correct user is returned"
        result.username == "alice"
        result.email == "alice@example.com"
    }

    def "should return null when user does not exist"() {
        given: "repository returns null"
        userRepository.findByUsername("nonexistent") >> null

        when: "getting non-existent user"
        def result = userService.getUserByUsername("nonexistent")

        then: "null is returned"
        result == null
    }

    // ==================== getUsers Tests ====================

    def "should get all users for existing project"() {
        given: "a project exists"
        def project = new Project(id: 1, name: "Project A")

        and: "users belong to this project"
        def user1 = new User(id: 1, username: "user1")
        def user2 = new User(id: 2, username: "user2")

        and: "repositories return data"
        projectRepository.findById(1) >> Optional.of(project)
        userRepository.findUsersByProjectsContainsOrderById(project) >> [user1, user2]
        teamService.getTeams() >> []

        when: "getting users for project"
        def result = userService.getUsers(1)

        then: "all users are returned"
        result.size() == 2
        result[0].username == "user1"
        result[1].username == "user2"
    }

    def "should throw ItemNotFoundException when project does not exist"() {
        given: "project does not exist"
        projectRepository.findById(999) >> Optional.empty()

        when: "trying to get users for non-existent project"
        userService.getUsers(999)

        then: "ItemNotFoundException is thrown"
        def exception = thrown(ItemNotFoundException)
        exception.message.contains("999")
    }

    // ==================== modifyUser Tests ====================

    @Unroll
    def "should change only the teams of the current project: #requested"() {
        given: "a user of projects 1 and 2 with teams in both, edited in project 1"
        mockProjectContext("admin", 1)
        def teamA1 = new Team(id: (short) 10, name: "A1")
        def teamA2 = new Team(id: (short) 11, name: "A2")
        def teamB = new Team(id: (short) 20, name: "B")
        Set<Team> teams = new HashSet<>([teamA1, teamB])
        def user = new User(username: "bob", projects: [new Project(id: 1), new Project(id: 2)] as Set, teams: teams)
        userRepository.findByUsername("bob") >> user
        teamRepository.findAllByDeletedOrderById(false) >> [teamA1, teamA2]

        when:
        def result = userService.modifyUser(new UserDtoRequest(username: "bob", teamsIds: requested))

        then: "the team of project 2 stays, and isn't told"
        1 * userRepository.save(user) >> user
        user.teams*.name as Set == expected as Set
        (result.teamsIds ?: []) as Set == shown as Set

        and: "the same collection, so that Hibernate writes only the changes"
        user.teams.is(teams)

        where:
        requested                              || expected          | shown
        null                                   || ["A1", "B"]       | [10 as short]
        [] as Set<Short>                       || ["B"]             | []
        [11 as short] as Set<Short>            || ["A2", "B"]       | [11 as short]
        [10 as short, 11 as short] as Set      || ["A1", "A2", "B"] | [10 as short, 11 as short]
        [20 as short, 99 as short] as Set      || ["B"]             | []
    }

    @Unroll
    def "should not find a user to modify: #description"() {
        given:
        mockProjectContext("admin", projectId)
        def team = new Team(id: (short) 20, name: "B")
        def user = exists ? new User(username: "victim", deleted: deleted, projects: [new Project(id: 2)] as Set, teams: [team] as Set) : null
        userRepository.findByUsername("victim") >> user

        when:
        userService.modifyUser(new UserDtoRequest(username: "victim", teamsIds: teamsIds))

        then:
        thrown(ItemNotFoundException)
        0 * userRepository.save(_)
        user == null || user.teams*.name == ["B"]

        where:
        description                | projectId | exists | deleted | teamsIds
        "of another project"       | 1         | true   | false   | [] as Set<Short>
        "of another project, read" | 1         | true   | false   | null
        "signed in to no project"  | 0         | true   | false   | [] as Set<Short>
        "deleted"                  | 2         | true   | true    | [] as Set<Short>
        "unknown"                  | 2         | false  | false   | [] as Set<Short>
    }

    // ==================== changePassword Tests ====================

    def "should change own password successfully"() {
        given: "authenticated user context"
        mockSecurityContext("alice")

        and: "user exists with current password"
        def user = new User(
                username: "alice",
                password: "encoded-old-password",
                changePassword: true
        )
        userRepository.findByUsername("alice") >> user

        and: "password change request"
        def request = new ChangePasswordDtoRequest(
                username: "alice",
                password: "old-password",
                newPassword: "new-password"
        )

        and: "password encoder matches old password and encodes new one"
        bcryptEncoder.matches("old-password", "encoded-old-password") >> true
        bcryptEncoder.encode("new-password") >> "encoded-new-password"
        userRepository.save(user) >> user

        when: "changing password"
        userService.changePassword(request)

        then: "password is changed"
        user.password == "encoded-new-password"
        user.changePassword == false
        1 * userRepository.save(user)
    }

    def "should throw exception when old password is incorrect"() {
        given: "authenticated user"
        mockSecurityContext("bob")

        and: "user exists"
        def user = new User(username: "bob", password: "encoded-password")
        userRepository.findByUsername("bob") >> user

        and: "password change request with wrong old password"
        def request = new ChangePasswordDtoRequest(
                username: "bob",
                password: "wrong-old-password",
                newPassword: "new-password"
        )

        and: "password does not match"
        bcryptEncoder.matches("wrong-old-password", "encoded-password") >> false

        when: "trying to change password"
        userService.changePassword(request)

        then: "IllegalArgumentException is thrown"
        def exception = thrown(IllegalArgumentException)
        exception.message == "Bad credentials"
        0 * userRepository.save(_)
    }

    def "should throw exception when user does not exist"() {
        given: "authenticated user changing own password"
        mockSecurityContext("nonexistent")

        and: "user does not exist (both calls return null)"
        userRepository.findByUsername("nonexistent") >> null

        and: "password change request"
        def request = new ChangePasswordDtoRequest(
                username: "nonexistent",
                password: "password",
                newPassword: "new-password"
        )

        when: "trying to change password"
        userService.changePassword(request)

        then: "IllegalArgumentException is thrown"
        def exception = thrown(IllegalArgumentException)
        exception.message == "The given user does not exist."
        0 * userRepository.save(_)
    }

    def "should allow changing ROBOT user password by another user"() {
        given: "authenticated admin user"
        mockSecurityContext("admin")

        and: "ROBOT user exists"
        def robotRole = new Role(name: Constants.ROLE_ROBOT)
        def robotUser = new User(
                username: "robot-user",
                password: "encoded-old-password",
                roles: [robotRole] as Set
        )
        userRepository.findByUsername("robot-user") >> robotUser

        and: "password change request for ROBOT user"
        def request = new ChangePasswordDtoRequest(
                username: "robot-user",
                password: "old-password",
                newPassword: "new-password"
        )

        and: "password encoder works"
        bcryptEncoder.matches("old-password", "encoded-old-password") >> true
        bcryptEncoder.encode("new-password") >> "encoded-new-password"
        userRepository.save(robotUser) >> robotUser

        when: "admin changes ROBOT password"
        userService.changePassword(request)

        then: "password is changed successfully"
        robotUser.password == "encoded-new-password"
        1 * userRepository.save(robotUser)
    }

    def "should throw exception when trying to change another non-ROBOT user password"() {
        given: "authenticated user"
        mockSecurityContext("alice")

        and: "another non-ROBOT user exists"
        def memberRole = new Role(name: Constants.ROLE_MEMBER)
        def otherUser = new User(
                username: "bob",
                password: "password",
                roles: [memberRole] as Set
        )
        userRepository.findByUsername("bob") >> otherUser

        and: "password change request for another user"
        def request = new ChangePasswordDtoRequest(
                username: "bob",
                password: "password",
                newPassword: "new-password"
        )

        when: "trying to change another user's password"
        userService.changePassword(request)

        then: "IllegalArgumentException is thrown"
        def exception = thrown(IllegalArgumentException)
        exception.message == "You cannot change the password of this user!"
        0 * bcryptEncoder.matches(_, _)
        0 * userRepository.save(_)
    }

    @Unroll
    def "should create authorities for roles: #roleNames"() {
        given: "a user with specific roles"
        def roles = roleNames.collect { new Role(name: it) } as Set
        def user = new User(
                username: "test-user",
                password: "pass",
                enabled: true,
                roles: roles
        )

        and: "repository returns the user"
        userRepository.findByUsername("test-user") >> user

        when: "loading user"
        def result = userService.loadUserByUsername("test-user")

        then: "the highest role and every role below it are authorities (SUPER > ADMIN > MEMBER > ROBOT > AGENT)"
        result.authorities.size() == expectedCount
        expectedAuthorities.every { expectedAuth ->
            result.authorities.any { it.authority == expectedAuth }
        }

        where: "testing different role combinations"
        roleNames                           || expectedCount | expectedAuthorities
        ["ADMIN"]                           || 4             | ["ROLE_ADMIN", "ROLE_MEMBER", "ROLE_ROBOT", "ROLE_AGENT"]
        ["ADMIN", "MEMBER"]                 || 4             | ["ROLE_ADMIN", "ROLE_MEMBER", "ROLE_ROBOT", "ROLE_AGENT"]
        ["SUPER", "ADMIN", "MEMBER"]        || 5             | ["ROLE_SUPER", "ROLE_ADMIN", "ROLE_MEMBER", "ROLE_ROBOT", "ROLE_AGENT"]
        ["MEMBER"]                          || 3             | ["ROLE_MEMBER", "ROLE_ROBOT", "ROLE_AGENT"]
        ["ROBOT"]                           || 2             | ["ROLE_ROBOT", "ROLE_AGENT"]
        ["UNKNOWN"]                         || 0             | []
    }

    // ==================== Helper Methods ====================

    private void setField(Object target, String fieldName, Object value) {
        Field field = target.class.getDeclaredField(fieldName)
        field.setAccessible(true)
        field.set(target, value)
    }

    private void mockSecurityContext(String username) {
        Authentication authentication = Mock()
        authentication.getName() >> username

        SecurityContext securityContext = Mock()
        securityContext.getAuthentication() >> authentication

        SecurityContextHolder.setContext(securityContext)
    }

    private void mockProjectContext(String username, Integer projectId) {
        def details = new CustomUserDetails(username, "password", [], true, false)
        details.setProjectId(projectId)
        SecurityContextHolder.context.authentication = new UsernamePasswordAuthenticationToken(details, null, [])
    }

    def cleanup() {
        SecurityContextHolder.clearContext()
    }
}