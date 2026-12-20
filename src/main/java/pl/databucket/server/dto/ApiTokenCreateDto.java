package pl.databucket.server.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** A new API token: its name and either the days it is valid or the moment it expires. */
@Getter
@Setter
public class ApiTokenCreateDto {

    @Schema(description = "What the token is for, e.g. Claude Code or CI pipeline", example = "Claude Code")
    private String name;

    @Schema(description = "Valid for this many days from now (or expiresAt)", example = "90",
            requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    private Integer days;

    @Schema(description = "Expires at this moment (or days)", requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    private Instant expiresAt;
}
