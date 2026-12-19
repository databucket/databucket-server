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
public class DataFilterConfigDto {

    @PropertyPaths
    private List<Map<String, Object>> properties;
    private Map<String, Object> logic;
    private Map<String, Object> tree;

}
