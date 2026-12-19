package pl.databucket.server.service;

import pl.databucket.server.configuration.Json;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;
import org.postgresql.util.PGobject;
import pl.databucket.server.exception.UnexpectedException;

import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import java.util.Map;

public class ServiceUtils {

    public void convertPropertiesColumns(List<Map<String, Object>> source) {
        for (Map<String, Object> map : source) {
            for (Map.Entry<String, Object> entry : map.entrySet()) {
                if (entry.getValue() != null) {
                    if (entry.getValue() instanceof Timestamp) {
                        entry.setValue(((Timestamp) entry.getValue()).toInstant().toString());
                    } else if (entry.getValue() instanceof PGobject) {
                        String value = ((PGobject) entry.getValue()).getValue();
                        if (value.startsWith("\"") && value.endsWith("\"")) {
                            // a JSON string: read, so that its escapes (\", \\, \n, \u00e9...) become the characters
                            entry.setValue(Json.MAPPER.readValue(value, String.class));
                        } else if (value.equals("true")) {
                            entry.setValue(true);
                        } else if (value.equals("false")) {
                            entry.setValue(false);
                        } else if (value.equals("null")) {
                            entry.setValue(null);
                        } else {
                            try {
                                Integer integerValue = Integer.parseInt(value);
                                entry.setValue(integerValue);
                            } catch (NumberFormatException e1) {
                                try {
                                    Double doubleValue = Double.parseDouble(value);
                                    entry.setValue(doubleValue);
                                } catch (NumberFormatException e2) {
                                    entry.setValue(value); // e.g. Json object
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    public void convertStringToMap(List<Map<String, Object>> source, String targetItemName) throws UnexpectedException {
        try {
            ObjectMapper mapper = Json.MAPPER;
            for (Map<String, Object> itemMap : source) {
                String targetItemValueStr = (String) itemMap.get(targetItemName);
                if (targetItemValueStr != null) {
                    Map<String, Object> targetItemMap = mapper.readValue(targetItemValueStr, new TypeReference<Map<String, Object>>() {
                    });
                    itemMap.put(targetItemName, targetItemMap);
                }
            }
        } catch (Exception e) {
            throw new UnexpectedException(e);
        }
    }

    public PGobject javaObjectToPGObject(Object object) throws JacksonException, SQLException {
        String jsonObjectAsStr = Json.MAPPER.writeValueAsString(object);
        PGobject pgObject = new PGobject();
        pgObject.setType("jsonb");
        pgObject.setValue(jsonObjectAsStr);

        return pgObject;
    }

}
