package pl.databucket.server.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import pl.databucket.server.configuration.Constants;

import java.time.Instant;

/**
 * An import of a dataset into a project (Management → Projects), run in the background: a large dataset (DEMO with
 * its history) can take longer than a proxy waits for an answer. The dialog asks for its state until it's done. Kept
 * in the database, so any instance can answer; the last import of a project replaces the ones before.
 */
@Getter
@Setter
@Entity
@Table(name = "dataset_imports", indexes = @Index(name = "dataset_imports_project", columnList = "project_id"))
public class DatasetImport {

    public static final String RUNNING = "RUNNING";
    public static final String DONE = "DONE";
    public static final String FAILED = "FAILED";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "import_id", updatable = false, nullable = false)
    private long id;

    // not a @TenantId: the imports belong to the super-admin area, which works across projects
    @Column(name = "project_id", nullable = false)
    private int projectId;

    @Column(name = "dataset_name", length = 200)
    private String datasetName;

    // RUNNING, DONE or FAILED
    @Column(nullable = false, length = 10)
    private String state;

    @Column(name = "row_count")
    private Integer rows;

    @Column(length = 2000)
    private String message;

    @Column(name = "started_by", length = Constants.USERNAME_MAX)
    private String startedBy;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(name = "finished_at")
    private Instant finishedAt;

    public static String cut(String text, int max) {
        return text == null || text.length() <= max ? text : text.substring(0, max);
    }
}
