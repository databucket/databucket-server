package pl.databucket.server.security.jwt;

import io.jsonwebtoken.io.AbstractSerializer;
import pl.databucket.server.configuration.Json;

import java.io.OutputStream;
import java.util.Map;

/**
 * The JSON of the tokens' header and claims, written with Jackson 3 (jjwt-jackson needs Jackson 2). jjwt finds it
 * through META-INF/services/io.jsonwebtoken.io.Serializer.
 */
public class JwtJsonSerializer extends AbstractSerializer<Map<String, ?>> {

    @Override
    protected void doSerialize(Map<String, ?> value, OutputStream out) {
        Json.MAPPER.writeValue(out, value);
    }
}
