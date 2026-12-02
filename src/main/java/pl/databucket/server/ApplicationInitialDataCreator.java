package pl.databucket.server;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Component;
import pl.databucket.server.configuration.Constants;
import pl.databucket.server.entity.Role;
import pl.databucket.server.entity.User;
import pl.databucket.server.repository.RoleRepository;
import pl.databucket.server.repository.UserRepository;

import java.io.IOException;
import java.security.SecureRandom;
import java.util.HashSet;
import java.util.Set;

@Component
public class ApplicationInitialDataCreator implements ApplicationRunner {

    private static final Logger logger = LoggerFactory.getLogger(ApplicationInitialDataCreator.class);

    // no letters and digits that look alike (l/1, O/0): the password is read from a log
    private static final String CHARACTERS = range('a', 'z') + range('A', 'Z') + range('2', '9');
    private static final int PASSWORD_LENGTH = 20;
    private static final SecureRandom RANDOM = new SecureRandom();

    // the password of the user super created on the first start; empty = a random one, written once to the log
    @Value("${databucket.super-password:}")
    private String superPassword;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private BCryptPasswordEncoder bcryptEncoder;

    public void run(ApplicationArguments args) throws IOException {
        createRoles();
        createSuperUser();
    }

    private void createRoles() {
        if (!roleRepository.existsByName(Constants.ROLE_SUPER)) {
            Role superAdminRole = new Role();
            superAdminRole.setName(Constants.ROLE_SUPER);
            roleRepository.save(superAdminRole);
        }

        if (!roleRepository.existsByName(Constants.ROLE_ADMIN)) {
            Role adminRole = new Role();
            adminRole.setName(Constants.ROLE_ADMIN);
            roleRepository.save(adminRole);
        }

        if (!roleRepository.existsByName(Constants.ROLE_MEMBER)) {
            Role userRole = new Role();
            userRole.setName(Constants.ROLE_MEMBER);
            roleRepository.save(userRole);
        }

        if (!roleRepository.existsByName(Constants.ROLE_ROBOT)) {
            Role userRole = new Role();
            userRole.setName(Constants.ROLE_ROBOT);
            roleRepository.save(userRole);
        }

        if (!roleRepository.existsByName(Constants.ROLE_AGENT)) {
            Role agentRole = new Role();
            agentRole.setName(Constants.ROLE_AGENT);
            roleRepository.save(agentRole);
        }
    }

    private void createSuperUser() {
        if (!userRepository.existsByUsername("super")) {
            Role superAdminRole = roleRepository.findByName(Constants.ROLE_SUPER);
            Set<Role> roles = new HashSet<>();
            roles.add(superAdminRole);

            User newUser = new User();
            newUser.setUsername("super");
            newUser.setRoles(roles);
            if (superPassword != null && !superPassword.isBlank()) {
                // chosen by whoever installs Databucket: no change needed
                newUser.setPassword(bcryptEncoder.encode(superPassword));
                newUser.setChangePassword(false);
                logger.info("Created the user 'super' with the password from databucket.super-password");
            } else {
                // only in the log: it has to be changed at the first sign-in
                String password = randomPassword();
                newUser.setPassword(bcryptEncoder.encode(password));
                newUser.setChangePassword(true);
                logger.warn("\n"
                        + "********************************************************************************\n"
                        + "  Created the user 'super' with the password: {}\n"
                        + "  Sign in and change it now (or set databucket.super-password before the first start).\n"
                        + "********************************************************************************", password);
            }
            userRepository.save(newUser);
        }
    }

    // the characters from first to last, without l, I and O
    private static String range(char first, char last) {
        StringBuilder characters = new StringBuilder();
        for (char c = first; c <= last; c++)
            if (c != 'l' && c != 'I' && c != 'O')
                characters.append(c);
        return characters.toString();
    }

    static String randomPassword() {
        StringBuilder password = new StringBuilder(PASSWORD_LENGTH);
        for (int i = 0; i < PASSWORD_LENGTH; i++)
            password.append(CHARACTERS.charAt(RANDOM.nextInt(CHARACTERS.length())));
        return password.toString();
    }

}
