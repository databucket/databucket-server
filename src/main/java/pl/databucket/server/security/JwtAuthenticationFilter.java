package pl.databucket.server.security;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.SignatureException;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.web.filter.OncePerRequestFilter;
import pl.databucket.server.exception.NoAccessToProjectException;
import pl.databucket.server.logging.LogContext;
import pl.databucket.server.service.ApiTokenService;
import pl.databucket.server.service.UserService;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;

public class JwtAuthenticationFilter extends OncePerRequestFilter {

    public static final String TOKEN_PREFIX = "Bearer ";
    public static final String HEADER_AUTHORIZATION = "Authorization";
    /** In the answers to a request with an API token: when the token expires (ISO 8601). */
    public static final String TOKEN_EXPIRES_HEADER = "Databucket-Token-Expires";
    /** The only request a password change token is good for. */
    static final String PASSWORD_CHANGE_PATH = "/api/users/password/change";
    static final String PASSWORD_CHANGE_REQUIRED = "The password has to be changed first: POST " + PASSWORD_CHANGE_PATH
            + " with username, password and newPassword, then sign in again.";

    @Autowired
    private UserService userService;

    @Autowired
    private TokenProvider jwtTokenUtil;

    @Autowired
    private ApiTokenService apiTokenService;

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) throws IOException, ServletException {
        String header = req.getHeader(HEADER_AUTHORIZATION);
        String username = null;
        String authToken = null;
        if (header != null && header.startsWith(TOKEN_PREFIX)) {
            authToken = header.trim().replaceFirst("\ufeff", "").replace(TOKEN_PREFIX, "");    // Fixing: Unexpected character ('�' (code 65533 / 0xfffd))
            if (authToken.startsWith(ApiTokenService.PREFIX)) {
                // an API token (Settings > Users > API tokens), not a JWT
                if (SecurityContextHolder.getContext().getAuthentication() == null)
                    authenticateApiToken(req, res, authToken);
                chain.doFilter(req, res);
                return;
            }
            try {
                username = jwtTokenUtil.getUsernameFromToken(authToken);
            } catch (io.jsonwebtoken.MalformedJwtException e) {
                logger.error("The token is broken", e);
            } catch (IllegalArgumentException e) {
                logger.error("An error occurred during getting user name from token", e);
            } catch (ExpiredJwtException e) {
//                logger.info("The token is expired and not valid anymore.");
            } catch (SignatureException e) {
//                logger.info("Authentication Failed. User name, password or token not valid.");
            } catch (JwtException e) {
                // any other token that isn't ours, e.g. an unsigned one ("alg": "none"): not signed in (401), not a 500
                logger.warn("Token refused: " + e.getMessage());
            }
        }

        if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {
            try {
                // checked on every request, as when signing in: a token lives for hours, the user or the project may
                // have been disabled, expired or taken apart since
                CustomUserDetails customUserDetails = userService.loadTokenUser(username, jwtTokenUtil.getProjectIdFromToken(authToken));

                boolean valid = jwtTokenUtil.validateToken(authToken, customUserDetails);
                if (valid && jwtTokenUtil.isPasswordChangeToken(authToken) && !isPasswordChange(req)) {
                    refusePasswordChangeToken(res);
                    return;
                }

                if (valid) {
                    UsernamePasswordAuthenticationToken authentication = jwtTokenUtil.getAuthentication(customUserDetails);
                    authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(req));
                    SecurityContextHolder.getContext().setAuthentication(authentication);
                    MDC.put(LogContext.USER, customUserDetails.getUsername());
                    MDC.put(LogContext.PROJECT, String.valueOf(customUserDetails.getProjectId()));
                }
            } catch (UsernameNotFoundException e) {
                // The token is signed correctly but its user no longer exists: leave the request unauthenticated
                logger.warn("Token for unknown user: " + username);
            } catch (NoAccessToProjectException e) {
                // The user or the project may not be used any more: unauthenticated (401), as a new sign-in is refused
                logger.info("Token refused for " + username + ": " + e.getMessage());
            }
        }

        chain.doFilter(req, res);
    }

    private void authenticateApiToken(HttpServletRequest req, HttpServletResponse res, String token) {
        try {
            CustomUserDetails customUserDetails = apiTokenService.authenticate(token);
            if (customUserDetails == null)
                return;
            UsernamePasswordAuthenticationToken authentication = jwtTokenUtil.getAuthentication(customUserDetails);
            authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(req));
            SecurityContextHolder.getContext().setAuthentication(authentication);
            // the clients warn before the token expires
            res.setHeader(TOKEN_EXPIRES_HEADER, customUserDetails.getApiTokenExpiresAt().toString());
            MDC.put(LogContext.USER, customUserDetails.getUsername());
            MDC.put(LogContext.PROJECT, String.valueOf(customUserDetails.getProjectId()));
        } catch (UsernameNotFoundException e) {
            logger.warn("API token of an unknown user");
        } catch (NoAccessToProjectException e) {
            logger.info("API token refused: " + e.getMessage());
        }
    }

    static boolean isPasswordChange(HttpServletRequest req) {
        String path = req.getRequestURI().substring(req.getContextPath().length());
        return "POST".equalsIgnoreCase(req.getMethod()) && PASSWORD_CHANGE_PATH.equals(path);
    }

    private static void refusePasswordChangeToken(HttpServletResponse res) throws IOException {
        res.setStatus(HttpServletResponse.SC_FORBIDDEN);
        res.setContentType("application/json");
        res.setCharacterEncoding("UTF-8");
        res.getWriter().write("{\"message\":\"" + PASSWORD_CHANGE_REQUIRED + "\"}");
    }
}