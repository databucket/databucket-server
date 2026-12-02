package pl.databucket.server.configuration

import org.springframework.security.authentication.AnonymousAuthenticationToken
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import spock.lang.Specification

class AuditingConfigurationSpec extends Specification {

    def cleanup() {
        SecurityContextHolder.clearContext()
    }

    def "should record the signed-in user"() {
        expect:
        AuditingConfiguration.auditor(new UsernamePasswordAuthenticationToken("john", null, [])) == "john"
    }

    def "should record system instead of Spring's anonymousUser on the public endpoints"() {
        given:
        def anonymous = new AnonymousAuthenticationToken("key", "anonymousUser", [new SimpleGrantedAuthority("ROLE_ANONYMOUS")])

        expect:
        AuditingConfiguration.auditor(anonymous) == "system"
    }

    def "should record nobody without an authentication (startup)"() {
        expect:
        AuditingConfiguration.auditor(null) == null
    }

    def "should give the auditor of the current security context"() {
        given:
        SecurityContextHolder.context.authentication =
                new AnonymousAuthenticationToken("key", "anonymousUser", [new SimpleGrantedAuthority("ROLE_ANONYMOUS")])

        expect:
        new AuditingConfiguration().auditorProvider().currentAuditor == Optional.of("system")
    }
}
