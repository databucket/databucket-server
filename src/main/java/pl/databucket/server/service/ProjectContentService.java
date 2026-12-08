package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.logging.AuditLog;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The content of a project: everything except the project itself and its users. Used by the super-admin area
 * (outside the project filter), so it works on the tables directly, for any project.
 */
@Service
public class ProjectContentService {

    // the project's own tables, in an order the foreign keys allow deleting them in
    // (schedules -> tasks, buckets; views -> columns, filters; tasks -> filters; buckets, columns, filters -> classes)
    private static final List<String[]> CONTENT = List.of(
            new String[]{"task_schedules", "Schedules"},
            new String[]{"views", "Views"},
            new String[]{"tasks", "Tasks"},
            new String[]{"buckets", "Buckets"},
            new String[]{"groups", "Groups"},
            new String[]{"tags", "Tags"},
            new String[]{"data_filters", "Filters"},
            new String[]{"data_columns", "Columns"},
            new String[]{"data_classes", "Classes"},
            new String[]{"data_enum", "Enums"},
            new String[]{"teams", "Teams"},
            new String[]{"svg", "Icons"}
    );

    private static final String BUCKETS = "SELECT bucket_id FROM buckets WHERE project_id = :p";
    private static final String GROUPS = "SELECT group_id FROM groups WHERE project_id = :p";
    private static final String TAGS = "SELECT tag_id FROM tags WHERE project_id = :p";
    private static final String TASKS = "SELECT task_id FROM tasks WHERE project_id = :p";
    private static final String VIEWS = "SELECT view_id FROM views WHERE project_id = :p";
    private static final String TEAMS = "SELECT team_id FROM teams WHERE project_id = :p";
    private static final String CLASSES = "SELECT class_id FROM data_classes WHERE project_id = :p";

    // the links between the project's objects, and between them and users
    private static final List<String> LINKS = List.of(
            "DELETE FROM buckets_teams WHERE bucket_id IN (" + BUCKETS + ") OR team_id IN (" + TEAMS + ")",
            "DELETE FROM buckets_users WHERE bucket_id IN (" + BUCKETS + ")",
            "DELETE FROM groups_buckets WHERE bucket_id IN (" + BUCKETS + ") OR group_id IN (" + GROUPS + ")",
            "DELETE FROM groups_teams WHERE group_id IN (" + GROUPS + ") OR team_id IN (" + TEAMS + ")",
            "DELETE FROM groups_users WHERE group_id IN (" + GROUPS + ")",
            "DELETE FROM tags_buckets WHERE bucket_id IN (" + BUCKETS + ") OR tag_id IN (" + TAGS + ")",
            "DELETE FROM tags_dataclasses WHERE tag_id IN (" + TAGS + ") OR class_id IN (" + CLASSES + ")",
            "DELETE FROM tasks_buckets WHERE bucket_id IN (" + BUCKETS + ") OR task_id IN (" + TASKS + ")",
            "DELETE FROM tasks_dataclasses WHERE task_id IN (" + TASKS + ") OR class_id IN (" + CLASSES + ")",
            "DELETE FROM views_buckets WHERE bucket_id IN (" + BUCKETS + ") OR view_id IN (" + VIEWS + ")",
            "DELETE FROM views_classes WHERE view_id IN (" + VIEWS + ") OR class_id IN (" + CLASSES + ")",
            "DELETE FROM views_teams WHERE view_id IN (" + VIEWS + ") OR team_id IN (" + TEAMS + ")",
            "DELETE FROM views_users WHERE view_id IN (" + VIEWS + ")",
            "DELETE FROM users_teams WHERE team_id IN (" + TEAMS + ")",
            "DELETE FROM task_schedule_runs WHERE project_id = :p"
    );

    @Autowired
    private NamedParameterJdbcTemplate jdbcTemplate;

    /**
     * What the project holds, as shown before clearing it: the number of objects of each kind (deleted ones excluded)
     * and the number of data rows in its buckets.
     */
    @Transactional(readOnly = true)
    public Map<String, Long> getContent(int projectId) {
        MapSqlParameterSource params = new MapSqlParameterSource("p", projectId);
        Map<String, Long> content = new LinkedHashMap<>();
        for (String[] table : CONTENT) {
            String deleted = "svg".equals(table[0]) ? "" : " AND deleted = false";
            content.put(table[1], jdbcTemplate.queryForObject(
                    "SELECT count(*) FROM " + table[0] + " WHERE project_id = :p" + deleted, params, Long.class));
        }

        long rows = 0;
        for (Long bucketId : bucketIds(projectId, false)) {
            Long count = jdbcTemplate.queryForObject(
                    "SELECT CASE WHEN to_regclass(:t) IS NULL THEN 0 ELSE 1 END", Map.of("t", quoted(bucketId)), Long.class);
            if (count != null && count > 0)
                rows += jdbcTemplate.getJdbcTemplate().queryForObject("SELECT count(*) FROM " + quoted(bucketId), Long.class);
        }
        content.put("Data rows", rows);
        return content;
    }

    // nothing in the project (objects deleted before don't count, they are only marked as deleted)
    @Transactional(readOnly = true)
    public boolean isEmpty(int projectId) {
        MapSqlParameterSource params = new MapSqlParameterSource("p", projectId);
        for (String[] table : CONTENT) {
            String deleted = "svg".equals(table[0]) ? "" : " AND deleted = false";
            Boolean exists = jdbcTemplate.queryForObject(
                    "SELECT EXISTS (SELECT 1 FROM " + table[0] + " WHERE project_id = :p" + deleted + ")", params, Boolean.class);
            if (Boolean.TRUE.equals(exists))
                return false;
        }
        return true;
    }

    /**
     * Removes the content of the project for good: the bucket tables with their data and history, and all objects of
     * the project, also those deleted before (they are only marked as deleted). The project and its users stay.
     */
    @Transactional
    public void clearProject(int projectId) {
        MapSqlParameterSource params = new MapSqlParameterSource("p", projectId);

        List<Long> buckets = bucketIds(projectId, true);
        for (Long bucketId : buckets) {
            jdbcTemplate.getJdbcTemplate().execute("DROP TABLE IF EXISTS " + quotedHistory(bucketId));
            jdbcTemplate.getJdbcTemplate().execute("DROP TABLE IF EXISTS " + quoted(bucketId));
        }

        // the access requests of 3.9.0 and 3.9.1: their table (with a foreign key to the buckets) stays in databases
        // created by those versions, a newer database doesn't have it
        if (Boolean.TRUE.equals(jdbcTemplate.queryForObject(
                "SELECT to_regclass('bucket_access_requests') IS NOT NULL", params, Boolean.class)))
            jdbcTemplate.update("DELETE FROM bucket_access_requests WHERE project_id = :p", params);
        for (String sql : LINKS)
            jdbcTemplate.update(sql, params);
        for (String[] table : CONTENT)
            jdbcTemplate.update("DELETE FROM " + table[0] + " WHERE project_id = :p", params);

        AuditLog.log("project.content-removed", "id={} buckets={}", projectId, buckets.size());
    }

    /**
     * Dropping a bucket table drops the triggers of its foreign key on "tags", which needs an ACCESS EXCLUSIVE lock on
     * "tags". The transactions that drop bucket tables take their locks first, before anything else, in the order a
     * write to a bucket takes them: the bucket tables of the project (data, then history: the insert trigger), then
     * "tags" (the foreign key check of the written row). Otherwise:
     * <ul>
     * <li>a transaction that read "tags" before (isEmpty) and then drops waited for another one doing the same: two
     * projects cleared or deleted at the same time;</li>
     * <li>a clear holding "tags" waited for a row being added to one of its buckets, which waited for "tags" — and the
     * clears of other projects queued for "tags" were picked as the victims too.</li>
     * </ul>
     * So the transactions that drop bucket tables run one after another, and a write to a bucket of the project waits
     * for the clear (or the clear for it).
     */
    public void lockForDroppingBuckets(int projectId) {
        List<String> tables = new ArrayList<>();
        for (Long bucketId : bucketIds(projectId, true))
            for (String table : List.of(quoted(bucketId), quotedHistory(bucketId)))
                if (Boolean.TRUE.equals(jdbcTemplate.queryForObject("SELECT to_regclass(:t) IS NOT NULL",
                        Map.of("t", table), Boolean.class)))
                    tables.add(table);
        tables.add("tags");
        jdbcTemplate.getJdbcTemplate().execute("LOCK TABLE " + String.join(", ", tables) + " IN ACCESS EXCLUSIVE MODE");
    }

    private List<Long> bucketIds(int projectId, boolean withDeleted) {
        return jdbcTemplate.queryForList(BUCKETS + (withDeleted ? "" : " AND deleted = false"),
                new MapSqlParameterSource("p", projectId), Long.class);
    }

    // the table names are built from ids read from the database, never from the client
    private static String quoted(long bucketId) {
        return "\"x-bucket-" + bucketId + "\"";
    }

    private static String quotedHistory(long bucketId) {
        return "\"x-bucket-" + bucketId + "-h\"";
    }
}
