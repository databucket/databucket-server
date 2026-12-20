package pl.databucket.server.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** An API token in the list; the token itself only in the answer to its creation. */
@Getter
@Setter
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ApiTokenDto {

    private Long id;
    private String name;
    @Schema(description = "The beginning of the token, to tell the tokens apart")
    private String prefix;
    private String createdBy;
    private Instant createdAt;
    private Instant expiresAt;
    private Instant lastUsedAt;
    private Boolean expired;
    @Schema(description = "The token: only when it is created, it can't be read again")
    private String token;
}
