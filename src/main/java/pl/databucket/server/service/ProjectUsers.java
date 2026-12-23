package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import pl.databucket.server.entity.User;
import pl.databucket.server.repository.UserRepository;
import pl.databucket.server.security.CustomUserDetails;

import java.util.Collection;
import java.util.List;

/**
 * The users the current project may refer to. Users belong to many projects, so Hibernate doesn't restrict them to the
 * current one (User has no @TenantId, unlike the other objects of a project): what a project does with a user given by
 * the client has to check it here.
 */
@Component
public class ProjectUsers {

    @Autowired
    private UserRepository userRepository;

    /** The project of the signed-in user; null without one (also for a token of no project). */
    static Integer currentProjectId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails details
                && details.getProjectId() != null && details.getProjectId() != 0)
            return details.getProjectId();
        return null;
    }

    /**
     * The users with these ids that may be linked to an object of the current project (a team, bucket, group, view):
     * the users of the project, and the signed-in user (a SUPER user importing a dataset joins its teams without being
     * assigned to the project). The others are left out, as ids that don't exist.
     */
    public List<User> find(Collection<Long> ids) {
        Integer projectId = currentProjectId();
        if (projectId == null || ids == null || ids.isEmpty())
            return List.of();
        return userRepository.findLinkable(ids, projectId, SecurityContextHolder.getContext().getAuthentication().getName());
    }

    /** Whether the user is assigned to the current project (and not deleted). */
    public static boolean isInCurrentProject(User user) {
        Integer projectId = currentProjectId();
        return user != null && !user.isDeleted() && projectId != null
                && user.getProjectsIds() != null && user.getProjectsIds().contains(projectId);
    }
}
