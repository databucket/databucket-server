package pl.databucket.server.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.entity.DatasetImport;

import java.time.Instant;

@Repository
public interface DatasetImportRepository extends JpaRepository<DatasetImport, Long> {

    DatasetImport findByIdAndProjectId(long id, int projectId);

    boolean existsByProjectIdAndStateAndStartedAtAfter(int projectId, String state, Instant after);

    // the imports of a project before a new one
    @Modifying
    @Transactional
    @Query("DELETE FROM DatasetImport i WHERE i.projectId = :projectId")
    void deleteByProject(@Param("projectId") int projectId);
}
