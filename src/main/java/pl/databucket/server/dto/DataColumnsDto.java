package pl.databucket.server.dto;

import jakarta.validation.Valid;
import lombok.Getter;
import lombok.Setter;
import pl.databucket.server.configuration.Constants;

import jakarta.validation.constraints.Size;
import java.util.Date;

@Getter
@Setter
public class DataColumnsDto {
    private Long id;
    @Size(min = Constants.NAME_MIN, max = Constants.NAME_MAX)
    private String name;
    @Size(max = Constants.DESCRIPTION_MAX)
    private String description;
    private Long classId;
    @Valid
    private DataColumnsConfigDto configuration;

    private String createdBy;
    private Date createdAt;
    private String modifiedBy;
    private Date modifiedAt;
}
