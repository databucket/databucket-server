package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.dto.ApiTokenCreateDto;
import pl.databucket.server.dto.ApiTokenDto;
import pl.databucket.server.entity.ApiToken;
import pl.databucket.server.entity.User;
import pl.databucket.server.exception.ItemAlreadyExistsException;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.exception.NoAccessToProjectException;
import pl.databucket.server.logging.AuditLog;
import pl.databucket.server.repository.ApiTokenRepository;
import pl.databucket.server.repository.UserRepository;
import pl.databucket.server.security.CustomUserDetails;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

/**
 * API tokens (Settings > Users > API tokens): an admin of the project makes them for its users, for AI agents (MCP)
 * and robots, valid for a chosen time up to {@code databucket.api-tokens.max-days}. A token acts as its user in its
 * project with the user's role, checked on every request as a sign-in token; it stops working when it expires, is
 * revoked, or its user is deleted, disabled or no longer in the project.
 */
@Service
public class ApiTokenService {

    /** Every token starts with it: the request filter tells it from a sign-in token (JWT) by it. */
    public static final String PREFIX = "dbk_";
    static final int NAME_MAX = 100;
    static final int PER_USER_MAX = 20;
    // the last use is written at most once in this time, not on every request
    private static final Duration LAST_USED_STEP = Duration.ofMinutes(5);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final ApiTokenRepository tokenRepository;
    private final UserRepository userRepository;
    private final UserService userService;
    private final NamedParameterJdbcTemplate jdbcTemplate;
    private final int maxDays;

    public ApiTokenService(ApiTokenRepository tokenRepository, UserRepository userRepository, UserService userService,
                           NamedParameterJdbcTemplate jdbcTemplate,
                           @Value("${databucket.api-tokens.max-days:365}") int maxDays) {
        this.tokenRepository = tokenRepository;
        this.userRepository = userRepository;
        this.userService = userService;
        this.jdbcTemplate = jdbcTemplate;
        this.maxDays = Math.max(1, maxDays);
    }

    public int getMaxDays() {
        return maxDays;
    }

    @Transactional(readOnly = true)
    public List<ApiTokenDto> getTokens(long userId) throws ItemNotFoundException {
        int projectId = projectUser(userId).projectId;
        Instant now = Instant.now();
        return tokenRepository.findAllByUserIdAndProjectIdOrderByCreatedAtDesc(userId, projectId).stream()
                .map(token -> toDto(token, now))
                .toList();
    }

    @Transactional
    public ApiTokenDto createToken(long userId, ApiTokenCreateDto request) throws ItemNotFoundException, ItemAlreadyExistsException {
        ProjectUser target = projectUser(userId);
        CustomUserDetails caller = caller();
        refuseApiToken(caller);
        // a token acts with its user's role: only a SUPER user gives one to a SUPER user (the management area)
        if (target.user.isSuperUser() && !caller.isSuperUser())
            throw new IllegalArgumentException("Only a SUPER user can create an API token for a SUPER user.");

        String name = request.getName() == null ? "" : request.getName().trim();
        if (name.isEmpty())
            throw new IllegalArgumentException("Give the token a name, e.g. what it is for.");
        if (name.length() > NAME_MAX)
            throw new IllegalArgumentException("The name of a token can have at most " + NAME_MAX + " characters.");
        if (tokenRepository.existsByUserIdAndProjectIdAndNameIgnoreCase(userId, target.projectId, name))
            throw new ItemAlreadyExistsException("The user already has an API token named '" + name + "'.");
        if (tokenRepository.countByUserIdAndProjectId(userId, target.projectId) >= PER_USER_MAX)
            throw new IllegalArgumentException("A user can have at most " + PER_USER_MAX
                    + " API tokens in a project: revoke the ones no longer used first.");

        Instant now = Instant.now();
        Instant expiresAt = expiresAt(request, now);

        String secret = PREFIX + Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes());
        ApiToken token = new ApiToken();
        token.setProjectId(target.projectId);
        token.setUser(target.user);
        token.setName(name);
        token.setPrefix(secret.substring(0, PREFIX.length() + 6));
        token.setTokenHash(hash(secret));
        token.setCreatedBy(caller.getUsername());
        token.setCreatedAt(now);
        token.setExpiresAt(expiresAt);
        ApiToken saved = tokenRepository.save(token);
        AuditLog.log("api-token.create", "id={} name={} user={} expires={}", saved.getId(), name,
                target.user.getUsername(), expiresAt);

        ApiTokenDto dto = toDto(saved, now);
        dto.setToken(secret);
        return dto;
    }

    @Transactional
    public void revokeToken(long userId, long tokenId) throws ItemNotFoundException {
        int projectId = projectUser(userId).projectId;
        ApiToken token = tokenRepository.findById(tokenId)
                .filter(found -> found.getProjectId() == projectId && found.getUser().getId() == userId)
                .orElseThrow(() -> new ItemNotFoundException(ApiToken.class, tokenId));
        tokenRepository.delete(token);
        AuditLog.log("api-token.revoke", "id={} name={} user={}", token.getId(), token.getName(),
                token.getUser().getUsername());
    }

    /**
     * The user of a token, as for a request with a sign-in token; null for a token that doesn't exist (any more) or
     * has expired.
     *
     * @throws NoAccessToProjectException the user or the project may not be used (disabled, expired, not a member)
     */
    public CustomUserDetails authenticate(String secret) throws NoAccessToProjectException {
        if (secret == null || !secret.startsWith(PREFIX))
            return null;
        ApiToken token = tokenRepository.findByTokenHash(hash(secret)).orElse(null);
        Instant now = Instant.now();
        if (token == null || !token.getExpiresAt().isAfter(now))
            return null;

        CustomUserDetails details = userService.loadTokenUser(token.getUser().getUsername(), token.getProjectId());
        // made before the user was restored (deleted and created again): never valid again
        if (details.getTokensValidFrom() != null && token.getCreatedAt().toEpochMilli() < details.getTokensValidFrom().getTime())
            return null;

        details.setApiTokenId(token.getId());
        details.setApiTokenExpiresAt(token.getExpiresAt());
        if (token.getLastUsedAt() == null || token.getLastUsedAt().plus(LAST_USED_STEP).isBefore(now))
            jdbcTemplate.update("UPDATE api_tokens SET last_used_at = :now WHERE token_id = :id",
                    Map.of("now", java.sql.Timestamp.from(now), "id", token.getId()));
        return details;
    }

    /** The tokens of a deleted user. */
    public void deleteTokensOfUser(long userId) {
        jdbcTemplate.update("DELETE FROM api_tokens WHERE user_id = :id", Map.of("id", userId));
    }

    /** The tokens of a deleted project. */
    public void deleteTokensOfProject(int projectId) {
        jdbcTemplate.update("DELETE FROM api_tokens WHERE project_id = :id", Map.of("id", projectId));
    }

    /** The tokens of users taken out of a project: they would work again if the user came back. */
    public void deleteTokensOutsideProjects() {
        jdbcTemplate.update("DELETE FROM api_tokens t WHERE NOT EXISTS (SELECT 1 FROM users_projects up"
                + " WHERE up.user_id = t.user_id AND up.project_id = t.project_id)", Map.of());
    }

    private Instant expiresAt(ApiTokenCreateDto request, Instant now) {
        Instant expiresAt;
        if (request.getDays() != null && request.getExpiresAt() != null)
            throw new IllegalArgumentException("Give either days or expiresAt, not both.");
        if (request.getDays() != null) {
            if (request.getDays() < 1)
                throw new IllegalArgumentException("A token is valid for at least 1 day.");
            if (request.getDays() > maxDays)
                throw new IllegalArgumentException("A token can be valid for at most " + maxDays + " days.");
            expiresAt = now.plus(request.getDays(), ChronoUnit.DAYS);
        } else if (request.getExpiresAt() != null) {
            expiresAt = request.getExpiresAt();
            if (!expiresAt.isAfter(now))
                throw new IllegalArgumentException("The token would have expired already: choose a later date.");
            // a day more: the end of the last allowed day in any time zone
            if (expiresAt.isAfter(now.plus(maxDays + 1L, ChronoUnit.DAYS)))
                throw new IllegalArgumentException("A token can be valid for at most " + maxDays + " days.");
        } else
            throw new IllegalArgumentException("Choose how long the token is valid: days or expiresAt.");
        return expiresAt.truncatedTo(ChronoUnit.MILLIS);
    }

    /**
     * A request with an API token can't make tokens nor sign-in tokens of other projects: a token would outlive its end
     * or its project through them.
     */
    public static void refuseApiToken(CustomUserDetails caller) {
        if (caller.getApiTokenId() != null)
            throw new ApiTokenNotAllowedException();
    }

    /** What needs a signed-in user, not an API token. */
    public static class ApiTokenNotAllowedException extends RuntimeException {
        public ApiTokenNotAllowedException() {
            super("Not with an API token: sign in as the user.");
        }
    }

    private record ProjectUser(User user, int projectId) {
    }

    // a user of the caller's project, not deleted
    private ProjectUser projectUser(long userId) throws ItemNotFoundException {
        Integer projectId = caller().getProjectId();
        User user = userRepository.findById(userId)
                .filter(found -> !found.isDeleted() && projectId != null && found.getProjectsIds() != null
                        && found.getProjectsIds().contains(projectId))
                .orElseThrow(() -> new ItemNotFoundException(User.class, userId));
        return new ProjectUser(user, projectId);
    }

    private static CustomUserDetails caller() {
        return (CustomUserDetails) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    private static ApiTokenDto toDto(ApiToken token, Instant now) {
        ApiTokenDto dto = new ApiTokenDto();
        dto.setId(token.getId());
        dto.setName(token.getName());
        dto.setPrefix(token.getPrefix());
        dto.setCreatedBy(token.getCreatedBy());
        dto.setCreatedAt(token.getCreatedAt());
        dto.setExpiresAt(token.getExpiresAt());
        dto.setLastUsedAt(token.getLastUsedAt());
        dto.setExpired(!token.getExpiresAt().isAfter(now));
        return dto;
    }

    private static byte[] randomBytes() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return bytes;
    }

    static String hash(String secret) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
