package pl.databucket.server.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.Getter;
import lombok.Setter;

import java.util.Map;

@Getter
@Setter
@Schema(description = "Data transfer object for creating new data")
public class DataCreateDTO {

    @Schema(description = "Tag ID", example = "1", requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    private Long tagId;

    // there is no owner: a reserved row is always owned by the signed-in user
    @Schema(description = "True reserves the new row for the signed-in user", example = "false",
            requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    private Boolean reserved;

    @Schema(description = "Data properties", example = "{\"name\": \"John\", \"age\": 34}",
            requiredMode = Schema.RequiredMode.NOT_REQUIRED)
    private Map<String, Object> properties;

}
