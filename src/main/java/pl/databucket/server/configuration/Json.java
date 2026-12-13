package pl.databucket.server.configuration;

import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;

/**
 * The plain JSON mapper of the code that works outside Spring's (SQL parameters, jsonb read with JDBC, the history,
 * the SSO cookie): with the defaults of Jackson 2, so the JSON stays as it was written before Jackson 3. Thread-safe.
 */
public final class Json {

    public static final ObjectMapper MAPPER = JsonMapper.builderWithJackson2Defaults().build();

    private Json() {
    }
}
