package pl.databucket.server.security.jwt;

import io.jsonwebtoken.io.AbstractDeserializer;
import pl.databucket.server.configuration.Json;
import tools.jackson.core.type.TypeReference;

import java.io.Reader;
import java.util.Map;

/**
 * Reads the JSON of the tokens' header and claims with Jackson 3 (jjwt-jackson needs Jackson 2). jjwt finds it
 * through META-INF/services/io.jsonwebtoken.io.Deserializer.
 */
public class JwtJsonDeserializer extends AbstractDeserializer<Map<String, ?>> {

    private static final TypeReference<Map<String, Object>> MAP = new TypeReference<>() {
    };

    @Override
    protected Map<String, ?> doDeserialize(Reader reader) {
        return Json.MAPPER.readValue(reader, MAP);
    }
}
