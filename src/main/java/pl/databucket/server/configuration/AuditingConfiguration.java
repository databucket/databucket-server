package pl.databucket.server.configuration;

import org.springframework.beans.factory.config.ConfigurableBeanFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Scope;
import org.springframework.data.domain.AuditorAware;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;

@Configuration
@EnableJpaAuditing(auditorAwareRef = "auditorProvider")
public class AuditingConfiguration {

    /** Created by / modified by of a change without a signed-in user (public endpoints), as in the audit log. */
    static final String SYSTEM = "system";

    @Bean
    @Scope(value= ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public AuditorAware<String> auditorProvider() {
        return () -> Optional.ofNullable(auditor(SecurityContextHolder.getContext().getAuthentication()));
    }

    // the signed-in user; "system" for the anonymous one of the public endpoints (sign-up, SSO registration,
    // confirmation, forgotten password) instead of Spring's "anonymousUser"; none without a request (startup)
    static String auditor(Authentication authentication) {
        if (authentication == null)
            return null;
        return authentication instanceof AnonymousAuthenticationToken ? SYSTEM : authentication.getName();
    }
}