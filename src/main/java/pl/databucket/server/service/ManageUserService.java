package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.security.authentication.AccountExpiredException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.configuration.AppProperties;
import pl.databucket.server.configuration.Constants;
import pl.databucket.server.dto.ForgotPasswordReqDTO;
import pl.databucket.server.dto.ManageUserDtoRequest;
import pl.databucket.server.dto.ManageUserDtoResponse;
import pl.databucket.server.dto.ResetPasswordDtoRequest;
import pl.databucket.server.dto.SignUpDtoRequest;
import pl.databucket.server.dto.UserMatchDto;
import pl.databucket.server.entity.Project;
import pl.databucket.server.entity.Role;
import pl.databucket.server.entity.User;
import pl.databucket.server.exception.DeletedUserNameException;
import pl.databucket.server.exception.ForbiddenRepetitionException;
import pl.databucket.server.exception.ItemAlreadyExistsException;
import pl.databucket.server.exception.ItemAlreadyUsedException;
import pl.databucket.server.exception.SomeItemsNotFoundException;
import pl.databucket.server.logging.AuditLog;
import pl.databucket.server.repository.ProjectRepository;
import pl.databucket.server.repository.RoleRepository;
import pl.databucket.server.repository.UserRepository;
import pl.databucket.server.security.TokenProvider;
import pl.databucket.server.service.mail.MailSenderService;

import jakarta.mail.MessagingException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;


@Service(value = "manageUserService")
public class ManageUserService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ApiTokenService apiTokenService;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private PasswordEncoder bcryptEncoder;

    @Autowired
    private TokenProvider jwtTokenUtil;

    @Autowired
    private MailSenderService mailSenderService;

    @Autowired
    private AppProperties appProperties;

    @Autowired
    private RegistrationService registrationService;

    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;

    @Transactional(readOnly = true)
    public List<ManageUserDtoResponse> getUsers() {
        return userRepository.findAllWithProjectsAndRolesByDeletedFalseOrderById().stream().map(ManageUserService::toDto)
                .collect(Collectors.toList());
    }

    /** The most users the search gives at once. */
    public static final int SEARCH_LIMIT = 20;

    /**
     * The users not deleted whose name or email contains the text (ignoring case), those whose name starts with it
     * first, at most limit (1..SEARCH_LIMIT); a blank text finds nobody.
     */
    @Transactional(readOnly = true)
    public List<UserMatchDto> searchUsers(String text, int limit) {
        String query = text == null ? "" : text.trim().toLowerCase(Locale.ROOT);
        if (query.isEmpty())
            return List.of();
        String escaped = query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return userRepository.searchActive("%" + escaped + "%", escaped + "%",
                        PageRequest.of(0, Math.max(1, Math.min(limit, SEARCH_LIMIT))))
                .stream().map(user -> new UserMatchDto(user.getId(), user.getUsername(), user.getEmail(), user.getDescription()))
                .toList();
    }

    @Transactional
    public ManageUserDtoResponse createUser(ManageUserDtoRequest manageUserDtoRequest) throws ItemAlreadyExistsException, SomeItemsNotFoundException {
        return createUser(manageUserDtoRequest, false);
    }

    /**
     * Creates a user, or with {@code restore} brings back the deleted user of that name with the values of the
     * request, as if it were created: the same row, so its name in created_by, modified_by, reserved_by, the history
     * and the audit points to it again. The password stays the random one from the deletion (the admin resets it as
     * for a new user) and the tokens issued before the restore stay refused.
     *
     * @throws DeletedUserNameException when the name belongs to a deleted user and {@code restore} isn't set
     */
    @Transactional
    public ManageUserDtoResponse createUser(ManageUserDtoRequest manageUserDtoRequest, boolean restore) throws ItemAlreadyExistsException, SomeItemsNotFoundException {
        User existing = userRepository.findByUsername(manageUserDtoRequest.getUsername());
        boolean restoring = existing != null && existing.isDeleted();
        if (restoring && !restore)
            // the name stays in created_by/modified_by, the history and the audit, so it isn't given to anyone else
            throw new DeletedUserNameException(existing.getUsername());
        if (existing != null && !restoring)
            throw new ItemAlreadyExistsException(User.class, manageUserDtoRequest.getUsername());

        String email = User.normalizeEmail(manageUserDtoRequest.getEmail());
        if (email != null && userRepository.existsByEmailIgnoreCase(email))
            throw new ItemAlreadyExistsException(User.class, "email", email);

        User user;
        if (restoring) {
            user = existing;
            user.setDeleted(false);
            user.setChangePassword(true);
            user.setLastSendEmailForgotPasswordLinkDate(null);
            user.setLastSendEmailTempPasswordDate(null);
            user.setTokensValidFrom(new Date());
            user.setRoles(new HashSet<>());
            user.setTeams(new HashSet<>());
        } else {
            user = new User();
            user.setUsername(manageUserDtoRequest.getUsername());
        }
        user.setEmail(manageUserDtoRequest.getEmail());
        user.setDescription(manageUserDtoRequest.getDescription());
        user.setEnabled(manageUserDtoRequest.isEnabled());
        user.setExpirationDate(manageUserDtoRequest.getExpirationDate());

        if (manageUserDtoRequest.getRolesIds() != null)
            user.setRoles(new HashSet<>(roleRepository.findAllById(singleRole(manageUserDtoRequest.getRolesIds()))));

        user.setProjects(new HashSet<>());
        if (manageUserDtoRequest.getProjectsIds() != null) {
            List<Project> projects = projectRepository.findAllByDeletedAndIdIn(false, manageUserDtoRequest.getProjectsIds());
            user.setProjects(new HashSet<>(projects));
        }

        User saved = userRepository.save(user);

        if (restoring)
            AuditLog.log("user.restore", "id={} name={}", saved.getId(), saved.getUsername());
        else
            AuditLog.log("user.create", "id={} name={}", saved.getId(), saved.getUsername());

        return toDto(saved);
    }

    /** Since 3.12.0 a user has one role (higher roles include the lower ones). */
    private static Set<Short> singleRole(Set<Short> rolesIds) {
        if (rolesIds.size() > 1)
            throw new IllegalArgumentException("A user has one role; higher roles include the lower ones (SUPER > ADMIN > MEMBER > ROBOT).");
        return rolesIds;
    }

    public void signUpUser(SignUpDtoRequest signUpDtoRequest) throws MessagingException {
        Set<Role> roles = new HashSet<>();
        roles.add(roleRepository.findByName(Constants.ROLE_MEMBER));

        User newUser = new User();
        newUser.setUsername(signUpDtoRequest.getUsername());
        newUser.setEmail(signUpDtoRequest.getEmail());
        newUser.setPassword(bcryptEncoder.encode(signUpDtoRequest.getPassword()));
        newUser.setEnabled(false);
        newUser.setChangePassword(false);
        newUser.setRoles(roles);
        newUser = userRepository.save(newUser);
        AuditLog.log("auth.signup", "id={} name={}", newUser.getId(), newUser.getUsername());

        // the projects and the message travel in the confirmation link and reach the SUPER admins once it is confirmed
        String link = jwtTokenUtil.packSignUpToJwts(newUser.getEmail(), signUpDtoRequest.getProjectsIds(),
                RegistrationService.cleanMessage(signUpDtoRequest.getMessage()));
        mailSenderService.sendConfirmationLink(newUser, signUpDtoRequest.getUrl() + link, appProperties.getMailFrom());
    }

    /**
     * A user name to suggest for an email: the part before @, made unique with a number when taken.
     */
    public String suggestUsername(String email) {
        String base = email.substring(0, email.indexOf('@') > 0 ? email.indexOf('@') : email.length()).trim();
        if (base.isEmpty())
            base = "user";
        if (base.length() > Constants.USERNAME_MAX)
            base = base.substring(0, Constants.USERNAME_MAX);
        String candidate = base;
        for (int i = 2; userRepository.existsByUsername(candidate); i++) {
            String suffix = String.valueOf(i);
            candidate = base.substring(0, Math.min(base.length(), Constants.USERNAME_MAX - suffix.length())) + suffix;
        }
        return candidate;
    }

    /**
     * Checks an account to be created after an SSO login, see {@link #createSsoUser}.
     *
     * @return the trimmed user name
     */
    public String checkNewSsoUser(String email, String username) throws ItemAlreadyExistsException {
        String name = username != null ? username.trim() : "";
        if (name.length() < Constants.NAME_MIN || name.length() > Constants.USERNAME_MAX)
            throw new IllegalArgumentException("The user name must have 1 to " + Constants.USERNAME_MAX + " characters");
        if (userRepository.existsByUsername(name))
            throw new ItemAlreadyExistsException(User.class, name);
        if (userRepository.existsByEmailIgnoreCase(User.normalizeEmail(email)))
            throw new IllegalStateException("An account with your email already exists. Sign in with single sign-on again.");
        return name;
    }

    /**
     * Account created by the person themselves after signing in through SSO: MEMBER, enabled, no projects and no
     * usable password (a random one nobody knows; they sign in through SSO).
     *
     * @throws IllegalArgumentException     when the user name is empty or too long
     * @throws ItemAlreadyExistsException   when the user name is taken
     * @throws IllegalStateException        when there is already an account with the email
     */
    public User createSsoUser(String email, String username) throws ItemAlreadyExistsException {
        String name = checkNewSsoUser(email, username);

        User newUser = new User();
        newUser.setUsername(name);
        newUser.setEmail(email);
        newUser.setPassword(bcryptEncoder.encode(UUID.randomUUID().toString()));
        newUser.setEnabled(true);
        newUser.setChangePassword(false);
        newUser.setRoles(new HashSet<>(Set.of(roleRepository.findByName(Constants.ROLE_MEMBER))));
        User saved = userRepository.save(newUser);
        AuditLog.log("auth.sso-signup", "id={} name={} email={}", saved.getId(), saved.getUsername(), email);
        return saved;
    }

    // The user of a confirmation link; an expired or invalid link, or one of a removed user, is refused
    private User confirmationUser(String jwts) {
        User user = null;
        if (!jwtTokenUtil.isTokenExpired(jwts))
            user = userRepository.findByEmailIgnoreCase(jwtTokenUtil.unpackFromJwts(jwts));

        if (user == null)
            throw new AccountExpiredException("The confirmation link is invalid or expired!");
        return user;
    }

    public void signUpUserConfirmation(String jwts) throws ForbiddenRepetitionException, MessagingException {
        User user = confirmationUser(jwts);

        if (user.getEnabled())
            throw new ForbiddenRepetitionException("The user has been already activated");

        user.setEnabled(true);
        userRepository.save(user);
        AuditLog.log("auth.signup-confirm", "id={} name={}", user.getId(), user.getUsername());

        mailSenderService.sendRegistrationConfirmation(user, appProperties.getMailFrom());

        TokenProvider.SignUpRequest request = jwtTokenUtil.readSignUpRequest(jwts);
        registrationService.notifySuperAdmins(user, request.projectIds(), request.message(), "sign-up");
    }

    public void forgotPasswordMessage(ForgotPasswordReqDTO forgotPasswordReqDTO) throws ForbiddenRepetitionException, MessagingException, UsernameNotFoundException {
        if (!userRepository.existsByEmailIgnoreCase(User.normalizeEmail(forgotPasswordReqDTO.getEmail())))
            throw new UsernameNotFoundException("User not found! Make sure you have entered the correct email address.");

        User user = userRepository.findByEmailIgnoreCase(User.normalizeEmail(forgotPasswordReqDTO.getEmail()));

        if (user.getLastSendEmailForgotPasswordLinkDate() != null) {
            Instant lastSendEmailTime = user.getLastSendEmailForgotPasswordLinkDate().toInstant();
            Instant currentTime = Instant.now();

            if (ChronoUnit.HOURS.between(lastSendEmailTime, currentTime) < 48)
                throw new ForbiddenRepetitionException("The confirmation link has been send within last 48 hours. Search it in your email inbox.");
        }

        mailSenderService.sendForgotPasswordLink(user, forgotPasswordReqDTO.getUrl() + jwtTokenUtil.packToJwts(user.getEmail()), appProperties.getMailFrom());
        user.setLastSendEmailForgotPasswordLinkDate(new Date());
        userRepository.save(user);
        AuditLog.log("auth.forgot-password", "id={} name={}", user.getId(), user.getUsername());
    }

    @Transactional
    public ManageUserDtoResponse modifyUser(ManageUserDtoRequest manageUserDtoRequest) throws ItemAlreadyExistsException {
        User user = existingUser(manageUserDtoRequest.getUsername());

        String email = User.normalizeEmail(manageUserDtoRequest.getEmail());
        if (email != null && userRepository.existsByEmailIgnoreCaseAndIdNot(email, user.getId()))
            throw new ItemAlreadyExistsException(User.class, "email", email);

        // clear last send email dates when changed email address
        if (user.getEmail() != null && !user.getEmail().equals(email)) {
            user.setLastSendEmailForgotPasswordLinkDate(null);
            user.setLastSendEmailTempPasswordDate(null);
        }

        user.setEmail(manageUserDtoRequest.getEmail());
        user.setDescription(manageUserDtoRequest.getDescription());
        user.setEnabled(manageUserDtoRequest.isEnabled());
        user.setExpirationDate(manageUserDtoRequest.getExpirationDate());

        if (manageUserDtoRequest.getRolesIds() != null)
            user.setRoles(new HashSet<>(roleRepository.findAllById(singleRole(manageUserDtoRequest.getRolesIds()))));
        else
            user.setRoles(null);

        if (manageUserDtoRequest.getProjectsIds() != null) {
            List<Project> projects = projectRepository.findAllByDeletedAndIdIn(false, manageUserDtoRequest.getProjectsIds());
            user.setProjects(new HashSet<>(projects));
        }

        User saved = userRepository.saveAndFlush(user);
        // out of a project: its API tokens there go too
        apiTokenService.deleteTokensOutsideProjects();

        AuditLog.log("user.modify", "id={} name={}", saved.getId(), saved.getUsername());

        return toDto(saved);
    }

    /** Sets the password given by SUPER; the user has to change it at the next sign-in, unless changePassword is false. */
    public void resetPassword(ResetPasswordDtoRequest userDto) {
        User user = userRepository.findByUsername(userDto.getUsername());
        if (user != null && !user.isDeleted()) {
            user.setPassword(bcryptEncoder.encode(userDto.getPassword()));
            user.setChangePassword(!Boolean.FALSE.equals(userDto.getChangePassword()));
            userRepository.save(user);
            AuditLog.log("user.password-reset", "id={} name={}", user.getId(), user.getUsername());
        } else
            throw new IllegalArgumentException("The given user does not exist.");
    }

    public void resetAndSendPassword(String jwts) throws ForbiddenRepetitionException, MessagingException {
        User user = confirmationUser(jwts);

        if (user.getLastSendEmailTempPasswordDate() != null) {
            Instant lastSendEmailTime = user.getLastSendEmailTempPasswordDate().toInstant();
            Instant currentTime = Instant.now();

            if (ChronoUnit.HOURS.between(lastSendEmailTime, currentTime) < 48)
                throw new ForbiddenRepetitionException("The temporary password has been send within last 48 hours. Search it in your email inbox.");
        }

        String newPassword = randomPassword();

        mailSenderService.sendNewPassword(user, newPassword, appProperties.getMailFrom());

        user.setPassword(bcryptEncoder.encode(newPassword));
        user.setChangePassword(true);
        user.setLastSendEmailTempPasswordDate(new Date());
        userRepository.save(user);
        AuditLog.log("auth.temp-password", "id={} name={}", user.getId(), user.getUsername());
    }

    // without the characters that look alike (0 O, 1 l I), as in ResetPasswordDialog.jsx
    private static final String PASSWORD_CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    private static final int PASSWORD_LENGTH = 16;
    private static final SecureRandom RANDOM = new SecureRandom();

    static String randomPassword() {
        StringBuilder password = new StringBuilder(PASSWORD_LENGTH);
        for (int i = 0; i < PASSWORD_LENGTH; i++)
            password.append(PASSWORD_CHARACTERS.charAt(RANDOM.nextInt(PASSWORD_CHARACTERS.length())));
        return password.toString();
    }

    private User existingUser(String username) {
        User user = userRepository.findByUsername(username);
        if (user == null || user.isDeleted())
            throw new IllegalArgumentException("The given user does not exist.");
        return user;
    }

    /**
     * Soft delete: the account can't sign in any more (disabled, password and email cleared) and disappears from the
     * lists; its projects, teams and the users of buckets, views and groups lose it. The row and the name stay, so
     * created_by, modified_by, reserved_by, the history and the audit keep pointing at this user, and the name can't
     * be given to anyone else. Refused for the signed-in user and for a user that jobs run as (they would fail).
     */
    @Transactional(rollbackFor = Exception.class)
    public void deleteUser(long id) throws ItemAlreadyUsedException {
        User user = userRepository.findById(id).filter(found -> !found.isDeleted())
                .orElseThrow(() -> new IllegalArgumentException("The given user does not exist."));

        if (user.getUsername().equals(SecurityContextHolder.getContext().getAuthentication().getName()))
            throw new IllegalArgumentException("You can't delete your own account.");

        // plain SQL: jobs of all projects (the entity is limited to the current project)
        List<String> jobs = jdbcTemplate.query(
                "SELECT s.schedule_name, p.project_name FROM task_schedules s"
                        + " JOIN projects p ON p.project_id = s.project_id"
                        + " WHERE s.run_as = :name AND s.deleted IS NOT TRUE ORDER BY p.project_name, s.schedule_name",
                Map.of("name", user.getUsername()),
                (rs, i) -> "Job '" + rs.getString(1) + "' in the project '" + rs.getString(2) + "'");
        if (!jobs.isEmpty())
            throw new ItemAlreadyUsedException(String.join("\n", jobs)
                    + "\nThey run as this user: save them as another user (Settings > Jobs) or delete them first.");

        user.setDeleted(true);
        user.setEnabled(false);
        user.setEmail(null);
        user.setPassword(bcryptEncoder.encode(UUID.randomUUID().toString()));
        user.setProjects(new HashSet<>());
        user.setTeams(new HashSet<>());
        userRepository.saveAndFlush(user);

        // links owned by the project objects, of all projects
        Map<String, Object> params = Map.of("id", id);
        for (String table : List.of("buckets_users", "views_users", "groups_users"))
            jdbcTemplate.update("DELETE FROM " + table + " WHERE user_id = :id", params);
        apiTokenService.deleteTokensOfUser(id);

        AuditLog.log("user.delete", "id={} name={}", user.getId(), user.getUsername());
    }

    // by hand: ModelMapper (reflection per object) took most of the time of a list of thousands of users
    static ManageUserDtoResponse toDto(User user) {
        ManageUserDtoResponse dto = new ManageUserDtoResponse();
        dto.setId(user.getId());
        dto.setUsername(user.getUsername());
        dto.setDescription(user.getDescription());
        dto.setEmail(user.getEmail());
        dto.setEnabled(user.getEnabled());
        dto.setExpirationDate(user.getExpirationDate());
        dto.setRolesIds(user.getRolesIds());
        dto.setProjectsIds(user.getProjectsIds());
        dto.setCreatedBy(user.getCreatedBy());
        dto.setCreatedAt(user.getCreatedAt());
        dto.setModifiedBy(user.getModifiedBy());
        dto.setModifiedAt(user.getModifiedAt());
        return dto;
    }
}
