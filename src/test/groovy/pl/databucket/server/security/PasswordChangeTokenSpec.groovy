package pl.databucket.server.security

import org.springframework.mock.web.MockFilterChain
import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import pl.databucket.server.service.UserService
import spock.lang.Specification
import spock.lang.Unroll

import java.lang.reflect.Field

class PasswordChangeTokenSpec extends Specification {

    TokenProvider tokenProvider = new TokenProvider()
    UserService userService = Mock()
    JwtAuthenticationFilter filter = new JwtAuthenticationFilter()
    def authentication = new UsernamePasswordAuthenticationToken("super", null, [new SimpleGrantedAuthority("ROLE_SUPER")])

    def setup() {
        setField(tokenProvider, "signingKey", "test-signing-key-that-is-long-enough-for-hs256")
        setField(tokenProvider, "expireHours", 24L)
        setField(filter, "jwtTokenUtil", tokenProvider)
        setField(filter, "userService", userService)
        userService.loadTokenUser("super", _) >> new CustomUserDetails("super", "", [new SimpleGrantedAuthority("ROLE_SUPER")], true, true)
        SecurityContextHolder.clearContext()
    }

    def cleanup() {
        SecurityContextHolder.clearContext()
    }

    def "should mark only the password change token"() {
        expect:
        tokenProvider.isPasswordChangeToken(tokenProvider.generatePasswordChangeToken(authentication))
        !tokenProvider.isPasswordChangeToken(tokenProvider.generateToken(authentication, 0))
    }

    def "should give the password change token a short life and no roles"() {
        when:
        def token = tokenProvider.generatePasswordChangeToken(authentication)
        def expiresIn = tokenProvider.getExpirationDateFromToken(token).time - System.currentTimeMillis()

        then:
        expiresIn <= TokenProvider.PASSWORD_CHANGE_MINUTES * 60 * 1000
        tokenProvider.getClaimFromToken(token, { it.get(TokenProvider.AUTHORITIES_KEY) }) == null
    }

    @Unroll
    def "should refuse the password change token for #method #path"() {
        given:
        def request = request(method, path, tokenProvider.generatePasswordChangeToken(authentication))
        def response = new MockHttpServletResponse()
        def chain = new MockFilterChain()

        when:
        filter.doFilter(request, response, chain)

        then:
        response.status == 403
        response.contentAsString.contains("The password has to be changed first")
        chain.request == null
        SecurityContextHolder.context.authentication == null

        where:
        method | path
        "GET"  | "/api/manage/users"
        "POST" | "/api/bucket/b/get"
        "POST" | "/mcp"
        "GET"  | "/api/users/password/change"
    }

    def "should let the password change token change the password, also under a context path"() {
        given:
        def request = request("POST", "/databucket/api/users/password/change", tokenProvider.generatePasswordChangeToken(authentication))
        request.contextPath = "/databucket"
        def chain = new MockFilterChain()

        when:
        filter.doFilter(request, new MockHttpServletResponse(), chain)

        then:
        chain.request != null
        SecurityContextHolder.context.authentication.name == "super"
    }

    def "should let a normal token through"() {
        given:
        def request = request("GET", "/api/manage/users", tokenProvider.generateToken(authentication, 0))
        def chain = new MockFilterChain()

        when:
        filter.doFilter(request, new MockHttpServletResponse(), chain)

        then:
        chain.request != null
        SecurityContextHolder.context.authentication.name == "super"
    }

    private static MockHttpServletRequest request(String method, String uri, String token) {
        def request = new MockHttpServletRequest(method, uri)
        request.addHeader(JwtAuthenticationFilter.HEADER_AUTHORIZATION, JwtAuthenticationFilter.TOKEN_PREFIX + token)
        request
    }

    private static void setField(Object target, String name, Object value) {
        Class<?> type = target.class
        while (type != null) {
            try {
                Field field = type.getDeclaredField(name)
                field.accessible = true
                field.set(target, value)
                return
            } catch (NoSuchFieldException ignored) {
                type = type.superclass
            }
        }
        throw new NoSuchFieldException(name)
    }
}
