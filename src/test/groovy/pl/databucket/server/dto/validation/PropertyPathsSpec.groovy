package pl.databucket.server.dto.validation

import jakarta.validation.Validation
import jakarta.validation.Validator
import pl.databucket.server.dto.DataClassDto
import pl.databucket.server.dto.DataClassItemDto
import pl.databucket.server.dto.DataFilterConfigDto
import pl.databucket.server.dto.DataFilterDto
import spock.lang.Shared
import spock.lang.Specification
import spock.lang.Unroll

class PropertyPathsSpec extends Specification {

    @Shared
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator()

    @Unroll
    def "should accept the path #path"() {
        expect:
        PropertyPaths.Validator.problem([[title: 'X', path: path]]) == null

        where:
        path << ['$.a', '$.a.b', '$.first name', '$.price(eur)', '$.zażółć', '$.a_1-b', '$.0']
    }

    @Unroll
    def "should refuse the path #path"() {
        expect:
        PropertyPaths.Validator.problem([[title: 'Login', path: path]]).contains(expected)

        where:
        path          || expected
        'login'       || "the path 'login' is not valid in the property 'Login'"
        '$'           || "'\$' is not valid"
        '$..x'        || "'\$..x' is not valid"
        '$.a.'        || "'\$.a.' is not valid"
        "\$.a'; drop" || "is not valid"
        '$.a/b'       || "is not valid"
        ''            || "'' is not valid"
        null          || "the path is missing in the property 'Login'"
    }

    def "should refuse a class with a property of a wrong path"() {
        given:
        DataClassDto dto = new DataClassDto(name: 'user', configuration: [
                new DataClassItemDto(title: 'Login', path: '$.login', type: 'string', uuid: 'u1'),
                new DataClassItemDto(title: 'Age', path: 'age', type: 'numeric', uuid: 'u2')])

        when:
        def violations = validator.validate(dto)

        then:
        violations*.propertyPath*.toString() == ['configuration']
        violations*.message == ["the path 'age' is not valid in the property 'Age': it must be like \$.a.b, the names of letters, digits, _, -, ( ) and spaces"]
    }

    def "should check the properties inside the configuration of a filter"() {
        given:
        DataFilterDto dto = new DataFilterDto(name: 'active', configuration: new DataFilterConfigDto(
                properties: [[title: 'Status', path: '$.status x.']], logic: [:]))

        when:
        def violations = validator.validate(dto)

        then:
        violations*.propertyPath*.toString() == ['configuration.properties']
    }

    def "should accept lists without properties"() {
        expect:
        PropertyPaths.Validator.problem(null) == null
        PropertyPaths.Validator.problem([]) == null
    }
}
