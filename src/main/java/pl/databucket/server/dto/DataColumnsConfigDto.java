package pl.databucket.server.dto;

import pl.databucket.server.dto.validation.PropertyPaths;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.Setter;

import java.util.List;
import java.util.Map;

// equals: Hibernate compares the jsonb value with its snapshot to tell whether the entity changed; without it every
// entity loaded in a read-write transaction was saved again (and its modified by/at overwritten)
@EqualsAndHashCode
@Getter
@Setter
public class DataColumnsConfigDto {

    private List<Map<String, Object>> columns;
    @PropertyPaths
    private List<Map<String, Object>> properties;
}
