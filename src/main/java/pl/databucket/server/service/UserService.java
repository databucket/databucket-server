package pl.databucket.server.service;

import org.modelmapper.ModelMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.configuration.Constants;
import pl.databucket.server.dto.ChangePasswordDtoRequest;
import pl.databucket.server.dto.UserDtoRequest;
import pl.databucket.server.dto.TeamDto;
import pl.databucket.server.dto.UserDtoResponse;
import pl.databucket.server.entity.Project;
import pl.databucket.server.entity.Team;
import pl.databucket.server.entity.User;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.exception.NoAccessToProjectException;
import pl.databucket.server.exception.SomeItemsNotFoundException;
import pl.databucket.server.logging.AuditLog;
import pl.databucket.server.repository.ProjectRepository;
import pl.databucket.server.repository.TeamRepository;
import pl.databucket.server.repository.UserRepository;
import pl.databucket.server.security.CustomUserDetails;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;


@Service(value = "userService")
public class UserService implements UserDetailsService {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private TeamRepository teamRepository;

    @Autowired
    private PasswordEncoder bcryptEncoder;

    @Autowired
    private TeamService teamService;

    @Autowired
    private ModelMapper modelMapper;

    // This method is used every time when authorized user want to do something.
    // This method must be as light as possible, so most of logic is moved into public controller when the user is trying to login
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        User user = userRepository.findByUsername(username);
        if (user == null || user.isDeleted())
            throw new UsernameNotFoundException("User not found: " + username);

        return new CustomUserDetails(
                user.getUsername(),
                user.getPassword(),
                getAuthority(user),
                user.getEnabled(),
                user.isSuperUser());
    }

    /**
     * The user of a request's token, checked as when signing in, because a token lives for hours: the user is enabled
     * and not expired, and for a token of a project (projectId other than 0) the user is still assigned to it and
     * the project is enabled and not expired. The roles are the current ones, not those written into the token.
     *
     * @throws UsernameNotFoundException  when the user doesn't exist (any more)
     * @throws NoAccessToProjectException when the user or the project may not be used now (the message says why)
     */
    @Transactional(readOnly = true)
    public CustomUserDetails loadTokenUser(String username, Integer projectId) throws NoAccessToProjectException {
        User user = userRepository.findWithProjectsAndRolesByUsername(username);
        if (user == null || user.isDeleted())
            throw new UsernameNotFoundException("User not found: " + username);
        if (!Boolean.TRUE.equals(user.getEnabled()))
            throw new NoAccessToProjectException("The user is disabled!");
        if (user.isExpired())
            throw new NoAccessToProjectException("User access has expired!");

        if (projectId != null && projectId != 0) {
            Project project = user.getProjects().stream()
                    .filter(item -> item.getId() == projectId)
                    .findFirst()
                    .orElseThrow(() -> new NoAccessToProjectException("The user is not assigned to given project!"));
            if (!project.getEnabled())
                throw new NoAccessToProjectException("The project is disabled!");
            if (project.isExpired())
                throw new NoAccessToProjectException("The project expired!");
        }

        CustomUserDetails details = new CustomUserDetails(user.getUsername(), user.getPassword(), getAuthority(user),
                true, user.isSuperUser());
        details.setProjectId(projectId);
        details.setTokensValidFrom(user.getTokensValidFrom());
        return details;
    }

    public User getUserByUsername(String username) {
        return userRepository.findByUsername(username);
    }

    public User getCurrentUser() {
        return getUserByUsername(SecurityContextHolder.getContext().getAuthentication().getName());
    }

    private Set<SimpleGrantedAuthority> getAuthority(User user) {
        Set<SimpleGrantedAuthority> authorities = new HashSet<>();
        // the role and every role below it, so hasRole('MEMBER') holds for an ADMIN too
        user.getImpliedRoleNames().forEach(name -> authorities.add(new SimpleGrantedAuthority("ROLE_" + name)));
        return authorities;
    }

    /**
     * The same conditions as signing in to a project: the user is assigned to it, and it is enabled and not expired.
     */
    @Transactional(readOnly = true)
    public void checkProjectAccess(String username, Integer projectId) throws NoAccessToProjectException {
        User user = userRepository.findByUsername(username);
        Project project = user.getProjects().stream()
                .filter(item -> projectId != null && item.getId() == projectId)
                .findFirst()
                .orElseThrow(() -> new NoAccessToProjectException("The user is not assigned to given project!"));

        if (!project.getEnabled())
            throw new NoAccessToProjectException("The project is disabled!");
        if (project.isExpired())
            throw new NoAccessToProjectException("The project expired!");
    }

    @Transactional(readOnly = true)
    public List<UserDtoResponse> getUsers(int projectId) throws ItemNotFoundException {
        Optional<Project> project = projectRepository.findById(projectId);
        if (project.isEmpty())
            throw new ItemNotFoundException(Project.class, projectId);

        Set<Short> projectTeams = teamService.getTeams().stream().map(TeamDto::getId).collect(Collectors.toSet());
        List<UserDtoResponse> usersDto = userRepository.findUsersByProjectsContainsOrderById(project.get()).stream()
                .map(user -> modelMapper.map(user, UserDtoResponse.class))
                .collect(Collectors.toList());

        // filter teams from current project
        for (UserDtoResponse userDto : usersDto) {
            if (userDto.getTeamsIds() != null)
                userDto.getTeamsIds().retainAll(projectTeams);
        }

        return usersDto;
    }


    /**
     * Sets the teams of a user of the current project. A user has the teams of all their projects in one collection:
     * only those of the current project are changed and returned.
     */
    @Transactional
    public UserDtoResponse modifyUser(UserDtoRequest userDtoRequest) throws ItemNotFoundException, SomeItemsNotFoundException {
        User user = userRepository.findByUsername(userDtoRequest.getUsername());
        // the same answer for a user of another project as for one that doesn't exist
        if (!ProjectUsers.isInCurrentProject(user))
            throw new ItemNotFoundException(User.class, userDtoRequest.getUsername());

        // the current project's only (@TenantId)
        List<Team> projectTeams = teamRepository.findAllByDeletedOrderById(false);
        Set<Short> projectTeamsIds = projectTeams.stream().map(Team::getId).collect(Collectors.toSet());

        if (userDtoRequest.getTeamsIds() != null) {
            if (user.getTeams() == null)
                user.setTeams(new HashSet<>());
            Set<Short> requested = new HashSet<>(userDtoRequest.getTeamsIds());
            user.getTeams().removeIf(team -> projectTeamsIds.contains(team.getId()) && !requested.contains(team.getId()));
            Set<Short> current = user.getTeams().stream().map(Team::getId).collect(Collectors.toSet());
            projectTeams.stream()
                    .filter(team -> requested.contains(team.getId()) && !current.contains(team.getId()))
                    .forEach(user.getTeams()::add);
        }

        User saved = userRepository.save(user);
        UserDtoResponse response = modelMapper.map(saved, UserDtoResponse.class);
        if (response.getTeamsIds() != null)
            response.getTeamsIds().retainAll(projectTeamsIds);
        AuditLog.log("user.modify-teams", "id={} name={} teams={}", saved.getId(), saved.getUsername(), response.getTeamsIds());
        return response;
    }

    public void changePassword(ChangePasswordDtoRequest changePasswordDtoRequest) {
        String name = SecurityContextHolder.getContext().getAuthentication().getName();

        // can not change password of another user except ROBOT or AGENT (accounts of programs)
        if (!name.equals(changePasswordDtoRequest.getUsername())) {
            User user = userRepository.findByUsername(changePasswordDtoRequest.getUsername());
            if (user != null && (user.getTopRole() == null || user.hasRoleAtLeast(Constants.ROLE_MEMBER)))
                throw new IllegalArgumentException("You cannot change the password of this user!");
        }

        User user = userRepository.findByUsername(changePasswordDtoRequest.getUsername());
        if (user != null) {
            // check the current password is correct
            if (!bcryptEncoder.matches(changePasswordDtoRequest.getPassword(), user.getPassword()))
                throw new IllegalArgumentException("Bad credentials");

            user.setPassword(bcryptEncoder.encode(changePasswordDtoRequest.getNewPassword()));
            user.setChangePassword(false);
            userRepository.save(user);
            AuditLog.log("auth.password-change", "user={}", user.getUsername());
        } else
            throw new IllegalArgumentException("The given user does not exist.");
    }

}
