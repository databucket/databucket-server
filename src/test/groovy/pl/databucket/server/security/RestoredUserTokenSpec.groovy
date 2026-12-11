package pl.databucket.server.security

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import io.jsonwebtoken.Jwts
import io.jsonwebtoken.security.Keys
import spock.lang.Specification

import java.lang.reflect.Field
import java.nio.charset.StandardCharsets

/** A restored user's tokens from before the restore stay refused (User.tokensValidFrom). */
class RestoredUserTokenSpec extends Specification {

    static final String KEY = "test-signing-key-that-is-long-enough-for-hs256"
    TokenProvider tokenProvider = new TokenProvider()

    def setup() {
        setField(tokenProvider, "signingKey", KEY)
        setField(tokenProvider, "expireHours", 24L)
    }

    private String token() {
        tokenProvider.generateToken(new UsernamePasswordAuthenticationToken("john", null, [new SimpleGrantedAuthority("ROLE_MEMBER")]), 1)
    }

    private static CustomUserDetails details(Date tokensValidFrom) {
        def details = new CustomUserDetails("john", "", [new SimpleGrantedAuthority("ROLE_MEMBER")], true, false)
        details.tokensValidFrom = tokensValidFrom
        return details
    }

    def "should accept a token when the user has no limit"() {
        expect:
        tokenProvider.validateToken(token(), details(null))
    }

    def "should refuse a token issued before the restore"() {
        given:
        def token = token()

        expect:
        !tokenProvider.validateToken(token, details(new Date(System.currentTimeMillis() + 2000)))
    }

    def "should compare a token in milliseconds: before the restore refused, after it accepted, also in the same second"() {
        given:
        def token = token()
        long issuedAtMs = tokenProvider.getClaimFromToken(token, { it.get(TokenProvider.ISSUED_AT_MS, Long) })

        expect:
        !tokenProvider.validateToken(token, details(new Date(issuedAtMs + 1)))
        tokenProvider.validateToken(token, details(new Date(issuedAtMs)))
        tokenProvider.validateToken(token, details(new Date(issuedAtMs - 1)))
    }

    def "should refuse an older token without milliseconds issued in the second of the restore"() {
        given: "a token as issued before 3.29.3: iat in whole seconds only"
        long now = System.currentTimeMillis()
        long second = now.intdiv(1000) * 1000
        def token = Jwts.builder().subject("john").issuedAt(new Date(now)).expiration(new Date(now + 60_000))
                .signWith(Keys.hmacShaKeyFor(KEY.getBytes(StandardCharsets.UTF_8)), Jwts.SIG.HS256).compact()

        expect:
        !tokenProvider.validateToken(token, details(new Date(second + 1)))
        tokenProvider.validateToken(token, details(new Date(second)))
        tokenProvider.validateToken(token, details(new Date(second - 1000)))
    }

    private static void setField(Object target, String fieldName, Object value) {
        Field field = target.class.getDeclaredField(fieldName)
        field.setAccessible(true)
        field.set(target, value)
    }
}
