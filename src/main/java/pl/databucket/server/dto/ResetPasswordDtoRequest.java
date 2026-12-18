package pl.databucket.server.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.*;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "A new password of a user, set by SUPER")
public class ResetPasswordDtoRequest {

    @Schema(description = "Username", example = "username", requiredMode = Schema.RequiredMode.REQUIRED)
    private String username;

    @Schema(description = "The new password", example = "example password", requiredMode = Schema.RequiredMode.REQUIRED)
    private String password;

    @Schema(description = "Whether the user has to change the password at the next sign-in; true when left out. "
            + "false suits the accounts of scripts and agents: the password can be used at once",
            example = "true", requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    private Boolean changePassword;

}
