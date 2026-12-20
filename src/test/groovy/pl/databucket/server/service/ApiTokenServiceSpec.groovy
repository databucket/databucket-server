package pl.databucket.server.service

import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.context.SecurityContextHolder
import pl.databucket.server.dto.ApiTokenCreateDto
import pl.databucket.server.entity.ApiToken
import pl.databucket.server.entity.Project
import pl.databucket.server.entity.Role
import pl.databucket.server.entity.User
import pl.databucket.server.exception.ItemAlreadyExistsException
import pl.databucket.server.exception.ItemNotFoundException
import pl.databucket.server.exception.NoAccessToProjectException
import pl.databucket.server.repository.ApiTokenRepository
import pl.databucket.server.repository.UserRepository
import pl.databucket.server.security.CustomUserDetails
import spock.lang.Specification
import spock.lang.Subject
import spock.lang.Unroll

import java.time.Instant
import java.time.temporal.ChronoUnit

class ApiTokenServiceSpec extends Specification {

    ApiTokenRepository tokenRepository = Mock()
    UserRepository userRepository = Mock()
    UserService userService = Mock()
    NamedParameterJdbcTemplate jdbc = Mock()

    @Subject
    ApiTokenService service = new ApiTokenService(tokenRepository, userRepository, userService, jdbc, 365)

    def setup() {
        signedInAs("admin", false, 10)
    }

    def cleanup() {
        SecurityContextHolder.clearContext()
    }

    def "should create a token: shown once, only its hash kept, valid for the chosen days"() {
        given:
        def agent = user(7, "agent", "AGENT", 10)
        userRepository.findById(7L) >> Optional.of(agent)
        ApiToken saved = null

        when:
        def dto = service.createToken(7, new ApiTokenCreateDto(name: " Claude Code ", days: 90))

        then:
        1 * tokenRepository.save(_ as ApiToken) >> { ApiToken token -> saved = token; token.id = 3; token }
        dto.token.startsWith("dbk_")
        dto.token.length() > 40
        dto.prefix == dto.token.substring(0, 10)
        dto.name == "Claude Code"
        !dto.expired
        saved.tokenHash == ApiTokenService.hash(dto.token)
        saved.tokenHash != dto.token
        saved.user.is(agent)
        saved.projectId == 10
        saved.createdBy == "admin"
        Math.abs(ChronoUnit.HOURS.between(Instant.now().plus(90, ChronoUnit.DAYS), saved.expiresAt)) < 1
    }

    def "should not show the token again in the list"() {
        given:
        userRepository.findById(7L) >> Optional.of(user(7, "agent", "AGENT", 10))
        def token = new ApiToken(id: 3, name: "CI", prefix: "dbk_abcdef", tokenHash: "x",
                createdAt: Instant.now(), expiresAt: Instant.now().minusSeconds(5))
        tokenRepository.findAllByUserIdAndProjectIdOrderByCreatedAtDesc(7, 10) >> [token]

        when:
        def list = service.getTokens(7)

        then:
        list.size() == 1
        list[0].token == null
        list[0].prefix == "dbk_abcdef"
        list[0].expired
    }

    @Unroll
    def "should refuse a token #reason"() {
        given:
        userRepository.findById(7L) >> Optional.of(user(7, "agent", "AGENT", 10))
        tokenRepository.existsByUserIdAndProjectIdAndNameIgnoreCase(7, 10, { it.equalsIgnoreCase("used") }) >> true // the database ignores the case
        tokenRepository.countByUserIdAndProjectId(7, 10) >> count

        when:
        service.createToken(7, request)

        then:
        thrown(exception)
        0 * tokenRepository.save(_)

        where:
        reason                       | request                                                                         | count || exception
        "without a name"             | new ApiTokenCreateDto(name: " ", days: 30)                                      | 0     || IllegalArgumentException
        "with a used name"           | new ApiTokenCreateDto(name: "USED", days: 30)                                   | 0     || ItemAlreadyExistsException
        "without an end"             | new ApiTokenCreateDto(name: "CI")                                               | 0     || IllegalArgumentException
        "longer than allowed"        | new ApiTokenCreateDto(name: "CI", days: 366)                                    | 0     || IllegalArgumentException
        "ending after the max date"  | new ApiTokenCreateDto(name: "CI", expiresAt: Instant.now().plus(400, ChronoUnit.DAYS)) | 0 || IllegalArgumentException
        "already expired"            | new ApiTokenCreateDto(name: "CI", expiresAt: Instant.now().minusSeconds(60))    | 0     || IllegalArgumentException
        "with both days and a date"  | new ApiTokenCreateDto(name: "CI", days: 30, expiresAt: Instant.now().plus(5, ChronoUnit.DAYS)) | 0 || IllegalArgumentException
        "over the limit of a user"   | new ApiTokenCreateDto(name: "CI", days: 30)                                     | 20    || IllegalArgumentException
    }

    def "should refuse a token of a user outside the project"() {
        given:
        userRepository.findById(7L) >> Optional.of(user(7, "other", "AGENT", 11))

        when:
        service.createToken(7, new ApiTokenCreateDto(name: "CI", days: 30))

        then:
        thrown(ItemNotFoundException)
    }

    def "should let only a SUPER user create a token of a SUPER user"() {
        given:
        userRepository.findById(1L) >> Optional.of(user(1, "super", "SUPER", 10))

        when: "an admin"
        service.createToken(1, new ApiTokenCreateDto(name: "CI", days: 30))

        then:
        thrown(IllegalArgumentException)

        when: "a SUPER user"
        signedInAs("root", true, 10)
        service.createToken(1, new ApiTokenCreateDto(name: "CI", days: 30))

        then:
        1 * tokenRepository.save(_) >> { ApiToken token -> token }
    }

    def "should not create a token with an API token: it would outlive its end"() {
        given:
        userRepository.findById(7L) >> Optional.of(user(7, "agent", "AGENT", 10))
        def details = new CustomUserDetails("admin", "x", [], true, false)
        details.projectId = 10
        details.apiTokenId = 5
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(details, null, []))

        when:
        service.createToken(7, new ApiTokenCreateDto(name: "CI", days: 30))

        then:
        thrown(ApiTokenService.ApiTokenNotAllowedException)
        0 * tokenRepository.save(_)
    }

    def "should revoke only a token of the user in the project"() {
        given:
        def agent = user(7, "agent", "AGENT", 10)
        userRepository.findById(7L) >> Optional.of(agent)
        def own = new ApiToken(id: 3, projectId: 10, user: agent, name: "CI")
        def ofOtherProject = new ApiToken(id: 4, projectId: 11, user: agent, name: "CI")
        tokenRepository.findById(3L) >> Optional.of(own)
        tokenRepository.findById(4L) >> Optional.of(ofOtherProject)

        when:
        service.revokeToken(7, 3)

        then:
        1 * tokenRepository.delete(own)

        when:
        service.revokeToken(7, 4)

        then:
        thrown(ItemNotFoundException)
        0 * tokenRepository.delete(_)
    }

    def "should sign in with a valid token as its user in its project"() {
        given:
        def token = stored("dbk_secret", Instant.now().plus(1, ChronoUnit.DAYS))
        def details = new CustomUserDetails("agent", "x", [], true, false)
        details.projectId = 10

        when:
        def result = service.authenticate("dbk_secret")

        then:
        1 * userService.loadTokenUser("agent", 10) >> details
        result.is(details)
        result.apiTokenId == 3
        result.apiTokenExpiresAt == token.expiresAt
        1 * jdbc.update({ it.contains("last_used_at") }, _ as Map)
    }

    def "should not write the last use on every request"() {
        given:
        def token = stored("dbk_secret", Instant.now().plus(1, ChronoUnit.DAYS))
        token.lastUsedAt = Instant.now().minusSeconds(30)
        userService.loadTokenUser("agent", 10) >> new CustomUserDetails("agent", "x", [], true, false)

        when:
        service.authenticate("dbk_secret")

        then:
        0 * jdbc.update(*_)
    }

    def "should not sign in with an unknown, expired or older-than-the-restore token"() {
        given:
        tokenRepository.findByTokenHash(ApiTokenService.hash("dbk_unknown")) >> Optional.empty()

        expect: "unknown"
        service.authenticate("dbk_unknown") == null

        when: "expired"
        stored("dbk_old", Instant.now().minusSeconds(1))

        then:
        service.authenticate("dbk_old") == null

        when: "made before the user was restored"
        def token = stored("dbk_restored", Instant.now().plus(1, ChronoUnit.DAYS))
        token.createdAt = Instant.now().minus(2, ChronoUnit.DAYS)
        def details = new CustomUserDetails("agent", "x", [], true, false)
        details.tokensValidFrom = new Date()
        userService.loadTokenUser("agent", 10) >> details

        then:
        service.authenticate("dbk_restored") == null
    }

    def "should refuse a token of a disabled user"() {
        given:
        stored("dbk_secret", Instant.now().plus(1, ChronoUnit.DAYS))
        userService.loadTokenUser("agent", 10) >> { throw new NoAccessToProjectException("The user is disabled!") }

        when:
        service.authenticate("dbk_secret")

        then:
        thrown(NoAccessToProjectException)
    }

    def "should leave a sign-in token (JWT) alone"() {
        expect:
        service.authenticate("eyJhbGciOiJIUzI1NiJ9.e30.x") == null
    }

    private ApiToken stored(String secret, Instant expiresAt) {
        def token = new ApiToken(id: 3, projectId: 10, user: new User(id: 7, username: "agent"), name: "CI",
                createdAt: Instant.now(), expiresAt: expiresAt)
        tokenRepository.findByTokenHash(ApiTokenService.hash(secret)) >> Optional.of(token)
        return token
    }

    private static User user(long id, String name, String roleName, int projectId) {
        def role = new Role(); role.name = roleName
        def project = new Project(); project.id = projectId
        def user = new User(id: id, username: name)
        user.roles = [role] as Set
        user.projects = [project] as Set
        return user
    }

    private static void signedInAs(String name, boolean superUser, int projectId) {
        def details = new CustomUserDetails(name, "x", [], true, superUser)
        details.projectId = projectId
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(details, null, []))
    }
}
