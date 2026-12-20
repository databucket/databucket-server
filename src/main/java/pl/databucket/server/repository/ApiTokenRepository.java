package pl.databucket.server.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import pl.databucket.server.entity.ApiToken;

import java.util.List;
import java.util.Optional;

@Repository
public interface ApiTokenRepository extends JpaRepository<ApiToken, Long> {

    @EntityGraph(attributePaths = "user")
    Optional<ApiToken> findByTokenHash(String tokenHash);

    List<ApiToken> findAllByUserIdAndProjectIdOrderByCreatedAtDesc(long userId, int projectId);

    long countByUserIdAndProjectId(long userId, int projectId);

    boolean existsByUserIdAndProjectIdAndNameIgnoreCase(long userId, int projectId, String name);
}
