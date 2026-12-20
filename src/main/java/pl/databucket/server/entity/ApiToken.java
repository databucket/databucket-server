package pl.databucket.server.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import pl.databucket.server.configuration.Constants;

import java.time.Instant;

/**
 * An API token of a user in one project (Settings > Users > API tokens): for AI agents (MCP) and robots, which can't
 * sign in again every day. It acts as its user with the user's role, until it expires or is revoked (deleted). Only the
 * SHA-256 of the token is kept; the token itself is shown once, when it is created.
 */
@Getter
@Setter
@Entity
@Table(name = "api_tokens", indexes = {
        @Index(name = "api_tokens_hash", columnList = "token_hash", unique = true),
        @Index(name = "api_tokens_user_project", columnList = "user_id, project_id")})
public class ApiToken {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "token_id", updatable = false, nullable = false)
    private long id;

    // not a @TenantId: a request with a token is matched to it before its project is known
    @Column(name = "project_id", nullable = false, updatable = false)
    private int projectId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, updatable = false)
    private User user;

    @Column(name = "token_name", nullable = false, length = 100)
    private String name;

    // the beginning of the token, to tell the tokens apart in the list
    @Column(name = "token_prefix", nullable = false, length = 20, updatable = false)
    private String prefix;

    @Column(name = "token_hash", nullable = false, length = 64, updatable = false)
    private String tokenHash;

    @Column(name = "created_by", length = Constants.USERNAME_MAX, updatable = false)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    // written with plain SQL (not recorded in the audit), at most once a few minutes
    @Column(name = "last_used_at")
    private Instant lastUsedAt;
}
