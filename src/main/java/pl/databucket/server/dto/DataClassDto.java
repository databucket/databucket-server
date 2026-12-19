package pl.databucket.server.dto;

import pl.databucket.server.dto.validation.PropertyPaths;
import lombok.Getter;
import lombok.Setter;
import pl.databucket.server.configuration.Constants;

import jakarta.validation.constraints.Size;
import java.util.Date;
import java.util.List;

@Getter
@Setter
public class DataClassDto {

    private Long id;
    @Size(min = Constants.NAME_MIN, max = Constants.NAME_MAX)
    private String name;
    @Size(max = Constants.DESCRIPTION_MAX)
    private String description;
    @PropertyPaths
    private List<DataClassItemDto> configuration;

    private String createdBy;
    private Date createdAt;
    private String modifiedBy;
    private Date modifiedAt;

}
