package pl.databucket.server

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder
import pl.databucket.server.entity.Role
import pl.databucket.server.entity.User
import pl.databucket.server.repository.RoleRepository
import pl.databucket.server.repository.UserRepository
import spock.lang.Specification

import java.lang.reflect.Field

class ApplicationInitialDataCreatorSpec extends Specification {

    static final String CONFIGURED = "configured " * 2

    UserRepository userRepository = Mock()
    RoleRepository roleRepository = Mock()
    BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4)
    ApplicationInitialDataCreator creator = new ApplicationInitialDataCreator()

    def setup() {
        setField(creator, "userRepository", userRepository)
        setField(creator, "roleRepository", roleRepository)
        setField(creator, "bcryptEncoder", encoder)
        roleRepository.existsByName(_) >> true
        roleRepository.findByName(_) >> new Role(id: 1, name: "SUPER")
    }

    def "should create super with the configured password, without a forced change"() {
        given:
        setField(creator, "superPassword", CONFIGURED)
        userRepository.existsByUsername("super") >> false
        User saved = null

        when:
        creator.run(null)

        then:
        1 * userRepository.save(_) >> { User user -> saved = user }
        encoder.matches(CONFIGURED, saved.password)
        !saved.changePassword
    }

    def "should create super with a random password that has to be changed when none is configured"() {
        given:
        setField(creator, "superPassword", value)
        userRepository.existsByUsername("super") >> false
        User saved = null

        when:
        creator.run(null)

        then:
        1 * userRepository.save(_) >> { User user -> saved = user }
        !encoder.matches("super", saved.password)
        saved.changePassword

        where:
        value << [null, "", "  "]
    }

    def "should not touch an existing super"() {
        given:
        setField(creator, "superPassword", CONFIGURED)
        userRepository.existsByUsername("super") >> true

        when:
        creator.run(null)

        then:
        0 * userRepository.save(_)
    }

    def "should generate different random passwords of 20 unambiguous characters"() {
        when:
        def passwords = (1..20).collect { ApplicationInitialDataCreator.randomPassword() }

        then:
        passwords.toSet().size() == 20
        passwords.every { it ==~ /[a-km-zA-HJ-NP-Z2-9]{20}/ }
    }

    private static void setField(Object target, String name, Object value) {
        Field field = target.class.getDeclaredField(name)
        field.accessible = true
        field.set(target, value)
    }
}
