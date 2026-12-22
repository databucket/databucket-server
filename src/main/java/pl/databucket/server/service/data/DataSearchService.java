package pl.databucket.server.service.data;

import org.springframework.dao.DataAccessException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.databucket.server.dto.DataDTO;
import pl.databucket.server.dto.DataGetDTO;
import pl.databucket.server.entity.Bucket;
import pl.databucket.server.entity.User;
import pl.databucket.server.exception.InvalidRuleException;
import pl.databucket.server.exception.UnknownColumnException;
import pl.databucket.server.repository.TagRepository;
import pl.databucket.server.service.BucketService;
import pl.databucket.server.service.UserService;
import pl.databucket.server.service.data.filter.LogicFilter;

import java.sql.SQLException;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * The search of a text in the data of all the buckets of the user (Ctrl+K): what the search box over the table of one
 * bucket finds (frontend utils/SearchLogic.js - keep both in sync), in every bucket. It reads whole tables, so each
 * bucket and the whole search have a time limit; the buckets not read in it are named in the answer.
 */
@Service
public class DataSearchService {

    public static final int MIN_LENGTH = 3;
    public static final int MAX_LENGTH = 200;
    /** The rows counted in a bucket; more are only said to be more. */
    static final int MAX_COUNT = 100;
    /** The rows of a bucket given with their properties. */
    static final int ROWS = 3;
    static final Duration BUCKET_TIME = Duration.ofSeconds(3);
    static final Duration TOTAL_TIME = Duration.ofSeconds(10);
    // cancelled statement: PostgreSQL and H2
    private static final String QUERY_CANCELED = "57014";

    private static final Logger logger = LoggerFactory.getLogger(DataSearchService.class);

    /** A row found. */
    public record Row(long id, Map<String, Object> properties) {
    }

    /** The rows found in a bucket: their number (more = there are more than that) and the first of them. */
    public record Found(long bucketId, int count, boolean more, List<Row> rows) {
    }

    /** The buckets with rows found, and the ids of the buckets there was no time to read (to the end). */
    public record Result(List<Found> found, List<Long> notSearched) {
    }

    private record Scope(User user, List<Bucket> buckets, List<Long> tagIds) {
    }

    private final JdbcTemplate jdbcTemplate;
    private final TransactionTemplate readTransaction;
    private final UserService userService;
    private final BucketService bucketService;
    private final TagRepository tagRepository;
    private final DataService dataService;
    // the last search of each user: an older one, whose answer nobody waits for any more, stops at the next bucket
    private final Map<Long, Object> lastSearches = new ConcurrentHashMap<>();
    LongSupplier nanoTime = System::nanoTime;

    public DataSearchService(JdbcTemplate jdbcTemplate, PlatformTransactionManager transactionManager, UserService userService,
                             BucketService bucketService, TagRepository tagRepository, DataService dataService) {
        this.jdbcTemplate = jdbcTemplate;
        this.readTransaction = new TransactionTemplate(transactionManager);
        this.readTransaction.setReadOnly(true);
        this.userService = userService;
        this.bucketService = bucketService;
        this.tagRepository = tagRepository;
        this.dataService = dataService;
    }

    /** @throws IllegalArgumentException when the text is too short or too long */
    public Result search(String text) throws InvalidRuleException, UnknownColumnException {
        String wanted = text == null ? "" : text.trim();
        if (wanted.length() < MIN_LENGTH || wanted.length() > MAX_LENGTH)
            throw new IllegalArgumentException("The text to search for must have from " + MIN_LENGTH + " to " + MAX_LENGTH + " characters.");

        // one transaction: the access checks compare the user and the buckets by identity
        Scope scope = readTransaction.execute(status -> {
            User user = userService.getCurrentUser();
            String lower = wanted.toLowerCase();
            return new Scope(user, bucketService.getAccessTreeBuckets(user), tagRepository.findAllByDeletedOrderById(false).stream()
                    .filter(tag -> tag.getName() != null && tag.getName().toLowerCase().contains(lower))
                    .map(tag -> tag.getId()).toList());
        });

        Object token = new Object();
        lastSearches.put(scope.user().getId(), token);
        try {
            return search(scope, searchLogic(wanted, scope.tagIds()), token);
        } finally {
            lastSearches.remove(scope.user().getId(), token);
        }
    }

    private Result search(Scope scope, Map<String, Object> logic, Object token) throws InvalidRuleException, UnknownColumnException {
        List<Found> found = new ArrayList<>();
        List<Long> notSearched = new ArrayList<>();
        long end = nanoTime.getAsLong() + TOTAL_TIME.toNanos();
        for (Bucket bucket : scope.buckets()) {
            // the timeout of a statement is in whole seconds
            long seconds = Math.min(BUCKET_TIME.toSeconds(), Duration.ofNanos(end - nanoTime.getAsLong()).toSeconds());
            if (seconds < 1 || lastSearches.get(scope.user().getId()) != token) {
                notSearched.add(bucket.getId());
                continue;
            }
            try {
                List<Long> ids = findIds(scope.user(), bucket, logic, (int) seconds);
                if (!ids.isEmpty())
                    found.add(new Found(bucket.getId(), Math.min(ids.size(), MAX_COUNT), ids.size() > MAX_COUNT,
                            readRows(scope.user(), bucket, ids.subList(0, Math.min(ids.size(), ROWS)))));
            } catch (DataAccessException e) {
                if (!isTimeout(e))
                    throw e;
                logger.info("Search in the data: no time to read the bucket {} ({} s)", bucket.getName(), seconds);
                notSearched.add(bucket.getId());
            }
        }
        return new Result(found, notSearched);
    }

    private List<Long> findIds(User user, Bucket bucket, Map<String, Object> logic, int seconds) throws InvalidRuleException, UnknownColumnException {
        DataGetDTO rules = new DataGetDTO();
        rules.setLogic(logic);
        LogicFilter filter = LogicFilter.of(user.getUsername(), rules);
        // as DataService.getData
        if (bucket.isProtectedData() && !user.isAdminUser())
            filter.require(COL.RESERVED_BY, Operator.equal, user.getUsername());

        Map<String, Object> params = new HashMap<>();
        Query query = filter.applyTo(new Query(bucket.getTableName()).select(COL.DATA_ID).from(), params, bucket.getIndexedPaths())
                .orderBy(COL.DATA_ID, params)
                .limitPage(params, MAX_COUNT + 1, 1);
        return limitedTo(seconds).queryForList(query.toString(logger, params), params, Long.class);
    }

    /** Statements cancelled after this time (own template: the timeout of the shared one is of everybody). */
    NamedParameterJdbcTemplate limitedTo(int seconds) {
        JdbcTemplate limited = new JdbcTemplate(Objects.requireNonNull(jdbcTemplate.getDataSource()));
        limited.setQueryTimeout(seconds);
        return new NamedParameterJdbcTemplate(limited);
    }

    private List<Row> readRows(User user, Bucket bucket, List<Long> ids) throws UnknownColumnException {
        return dataService.getData(user, bucket, ids).stream()
                .sorted(Comparator.comparing(DataDTO::getId))
                .map(row -> new Row(row.getId(), row.getProperties()))
                .toList();
    }

    /** A part of the properties, the id, a part of the name of the users of the row, or one of the tags. */
    static Map<String, Object> searchLogic(String text, List<Long> tagIds) {
        String contains = "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
        List<Object> any = new ArrayList<>();
        for (String field : List.of("properties", "owner", "createdBy", "modifiedBy"))
            any.add(Map.of("ilike", List.of(Map.of("var", field), contains)));
        if (text.matches("\\d{1,15}"))
            any.add(Map.of("==", List.of(Map.of("var", "id"), Long.valueOf(text))));
        if (!tagIds.isEmpty())
            any.add(Map.of("in", List.of(Map.of("var", "tagId"), tagIds)));
        return Map.of("or", any);
    }

    static boolean isTimeout(DataAccessException e) {
        if (e instanceof QueryTimeoutException)
            return true;
        for (Throwable cause = e; cause != null; cause = cause.getCause())
            if (cause instanceof SQLException sql && QUERY_CANCELED.equals(sql.getSQLState()))
                return true;
        return false;
    }
}
