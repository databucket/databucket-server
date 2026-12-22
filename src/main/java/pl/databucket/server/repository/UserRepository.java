package pl.databucket.server.repository;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import pl.databucket.server.entity.Project;
import pl.databucket.server.entity.User;

import java.util.List;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    User findByUsername(String name);
    @EntityGraph(attributePaths = {"projects", "roles"})
    User findWithProjectsAndRolesByUsername(String name);
    User findByEmailIgnoreCase(String email);
    boolean existsByUsername(String name);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCaseAndIdNot(String email, long id);
    List<User> findAllByIdIn(Iterable<Long> ids);
    List<User> findAllByIdInAndDeletedFalse(Iterable<Long> ids);
    List<User> findAllByOrderById();

    // Management > Users (deleted users not shown): all users with their roles and projects in one query (no query per user)
    @EntityGraph(attributePaths = {"projects", "roles"})
    List<User> findAllWithProjectsAndRolesByDeletedFalseOrderById();
    List<User> findUsersByProjectsContainsOrderById(Project project);
    List<User> findAllByUsernameIn(Iterable<String> userNames);

    // the search of Management (Ctrl+K): users not deleted whose name or email contains the text (patterns with % and _
    // escaped by \), the names that start with it first
    @Query("select u from User u where u.deleted = false"
            + " and (lower(u.username) like :contains escape '\\' or lower(u.email) like :contains escape '\\')"
            + " order by case when lower(u.username) like :starts escape '\\' then 0 else 1 end, u.username")
    List<User> searchActive(@Param("contains") String contains, @Param("starts") String starts, Pageable pageable);
}
