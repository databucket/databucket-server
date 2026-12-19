package pl.databucket.server.dto.validation;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import org.hibernate.validator.constraintvalidation.HibernateConstraintValidatorContext;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

// The properties of a class, columns, filter, task or job: each with a path like $.a.b (the same rule as the GUI)
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = PropertyPaths.Validator.class)
public @interface PropertyPaths {

    /** $ and one or more names: letters, digits, _, -, ( ) and spaces. */
    Pattern PATH = Pattern.compile("\\$(\\.[\\p{L}\\p{N}_\\-() ]+)+");

    String message() default "A property has no valid path";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};

    class Validator implements ConstraintValidator<PropertyPaths, List<?>> {

        /** What is wrong with the paths of the properties (items with getPath() or maps with "path"), or null. */
        public static String problem(List<?> properties) {
            if (properties == null)
                return null;
            for (Object property : properties) {
                Object path;
                Object title;
                if (property instanceof Map<?, ?> map) {
                    path = map.get("path");
                    title = map.get("title");
                } else if (property instanceof pl.databucket.server.dto.DataClassItemDto item) {
                    path = item.getPath();
                    title = item.getTitle();
                } else
                    continue;
                if (!(path instanceof String text) || !PATH.matcher(text).matches())
                    return "the path " + (path == null ? "is missing" : "'" + path + "' is not valid") + " in the property '"
                            + title + "': it must be like $.a.b, the names of letters, digits, _, -, ( ) and spaces";
            }
            return null;
        }

        @Override
        public boolean isValid(List<?> value, ConstraintValidatorContext context) {
            String problem = problem(value);
            if (problem == null)
                return true;
            // the problem quotes the path and the title: passed as a parameter, never interpolated itself
            HibernateConstraintValidatorContext hibernateContext = context.unwrap(HibernateConstraintValidatorContext.class);
            hibernateContext.disableDefaultConstraintViolation();
            hibernateContext.addMessageParameter("problem", problem)
                    .buildConstraintViolationWithTemplate("{problem}")
                    .addConstraintViolation();
            return false;
        }
    }
}
