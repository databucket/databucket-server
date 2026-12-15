package pl.databucket.server.service.data;

import tools.jackson.core.JacksonException;
import lombok.SneakyThrows;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import pl.databucket.server.dto.CustomColumnDto;
import pl.databucket.server.dto.DataCreateDTO;
import pl.databucket.server.dto.DataDTO;
import pl.databucket.server.dto.DataModifyDTO;
import pl.databucket.server.dto.DataRemoveDTO;
import pl.databucket.server.exception.InvalidRuleException;
import pl.databucket.server.entity.Bucket;
import pl.databucket.server.entity.User;
import pl.databucket.server.exception.DataNotFoundException;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.exception.UnexpectedException;
import pl.databucket.server.exception.UnknownColumnException;
import pl.databucket.server.logging.AuditLog;
import pl.databucket.server.mapper.DataRowMapper;
import pl.databucket.server.service.ServiceUtils;
import pl.databucket.server.service.data.filter.LogicFilter;

import java.io.IOException;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Types;
import java.util.*;


@Service
public class DataService {

    private final PlatformTransactionManager transactionManager;
    private final NamedParameterJdbcTemplate jdbcTemplate;
    private final ServiceUtils serviceUtils;
    Logger logger = LoggerFactory.getLogger(DataService.class);

    public DataService(NamedParameterJdbcTemplate jdbcTemplate, PlatformTransactionManager transactionManager) {
        this.jdbcTemplate = jdbcTemplate;
        this.transactionManager = transactionManager;
        this.serviceUtils = new ServiceUtils();
    }


    public DataDTO createData(User user, Bucket bucket, DataCreateDTO dataCreateDto) throws JacksonException, UnexpectedException, ItemNotFoundException, UnknownColumnException, SQLException {

        MapSqlParameterSource paramMap = new MapSqlParameterSource();
        if (dataCreateDto.getTagId() != null)
            paramMap.addValue(COL.TAG_ID, dataCreateDto.getTagId());

        paramMap.addValue(COL.CREATED_BY, user.getUsername());
        paramMap.addValue(COL.MODIFIED_BY, user.getUsername());
        if (dataCreateDto.getReserved() != null) {
            paramMap.addValue(COL.RESERVED, dataCreateDto.getReserved());
            if (dataCreateDto.getReserved())
                paramMap.addValue(COL.RESERVED_BY, user.getUsername());
        }
        paramMap.addValue(COL.PROPERTIES, serviceUtils.javaObjectToPGObject(dataCreateDto.getProperties()));

        KeyHolder keyHolder = new GeneratedKeyHolder();
        Query query = new Query(bucket.getTableName()).insertIntoValues(paramMap);
        jdbcTemplate.update(query.toString(logger, paramMap.getValues()), paramMap, keyHolder, new String[]{COL.DATA_ID});
        long id = Objects.requireNonNull(keyHolder.getKey()).intValue();
        AuditLog.log("data.create", "bucket={} id={}", bucket.getName(), id);
        // the new row as written, also when it isn't reserved in a bucket with protected data (the user may not see it
        // afterwards, but has just given it)
        return getData(bucket, id, null);
    }

    // all rows or none: a failed row rolls back the ones before it (e.g. a CSV import)
    @Transactional
    public void createData(User user, Bucket bucket, List<DataCreateDTO> dataList) {

        String sql = "INSERT INTO \"" + bucket.getTableName() + "\" (\"tag_id\", \"created_by\", \"modified_by\", \"reserved\", \"reserved_by\", \"properties\") VALUES (?, ?, ?, ?, ?, ?)";
        logger.debug("create " + dataList.size() + " data rows");
        logger.debug(sql);
        int[] result = jdbcTemplate.getJdbcTemplate().batchUpdate(sql, new BatchPreparedStatementSetter() {
            @SneakyThrows
            @Override
            public void setValues(PreparedStatement ps, int i) {
                DataCreateDTO dataCreateDTO = dataList.get(i);
                // tagId and reserved are optional, as in the single insert: no tag, and not reserved (the column default)
                boolean reserved = Boolean.TRUE.equals(dataCreateDTO.getReserved());
                if (dataCreateDTO.getTagId() != null)
                    ps.setLong(1, dataCreateDTO.getTagId());
                else
                    ps.setNull(1, Types.BIGINT);
                ps.setString(2, user.getUsername());
                ps.setString(3, user.getUsername());
                ps.setBoolean(4, reserved);
                ps.setString(5, reserved ? user.getUsername() : null);
                ps.setObject(6, serviceUtils.javaObjectToPGObject(dataCreateDTO.getProperties()));
            }

            @Override
            public int getBatchSize() {
                return dataList.size();
            }
        });
        AuditLog.log("data.create", "bucket={} count={}", bucket.getName(), dataList.size());
    }

    public DataDTO getData(User user, Bucket bucket, long id) throws UnknownColumnException {
        return getData(bucket, id, bucket.isProtectedData() && !user.isAdminUser() ? user.getUsername() : null);
    }

    // owner: only a row reserved by this user, or null for any row
    private DataDTO getData(Bucket bucket, long id, String owner) throws UnknownColumnException {
        Map<String, Object> conditions = new LinkedHashMap<>();
        conditions.put(COL.DATA_ID, id);
        if (owner != null)
            conditions.put(COL.RESERVED_BY, owner);

        Map<String, Object> paramMap = new HashMap<>();
        Query queryData = new Query(bucket.getTableName())
                .select("*")
                .from()
                .where(conditions, paramMap);

        return jdbcTemplate.queryForObject(queryData.toString(logger, paramMap), paramMap, new DataRowMapper());
    }

    public List<DataDTO> getData(User user, Bucket bucket, List<Long> ids) throws UnknownColumnException {
        Map<String, Object> conditions = new LinkedHashMap<>();
        conditions.put(COL.DATA_ID, ids);
        if (bucket.isProtectedData() && !user.isAdminUser())
            conditions.put(COL.RESERVED_BY, user.getUsername());

        Map<String, Object> paramMap = new HashMap<>();
        Query queryData = new Query(bucket.getTableName())
                .select("*")
                .from()
                .where(conditions, paramMap);

        return jdbcTemplate.query(queryData.toString(logger, paramMap), paramMap, new DataRowMapper());
    }

    public Map<ResultField, Object> getData(User user, Bucket bucket, Optional<List<CustomColumnDto>> inColumns, LogicFilter queryRule, Integer page, Integer limit, String sort) throws ItemNotFoundException, UnknownColumnException, UnexpectedException {
        return getData(user, bucket, inColumns, queryRule, page, limit, sort, true);
    }

    /**
     * One page of the data rows matching the rules. With count, also the number of all matching rows (TOTAL), which
     * reads every one of them: slow when many rows match, so a client that knows it already (the next page of the same
     * rules) skips it. A limit of 0 is the request for the count, so it always counts.
     */
    public Map<ResultField, Object> getData(User user, Bucket bucket, Optional<List<CustomColumnDto>> inColumns, LogicFilter queryRule, Integer page, Integer limit, String sort, boolean count) throws ItemNotFoundException, UnknownColumnException, UnexpectedException {

        List<CustomColumnDto> columns = null;
        Map<String, Object> paramMap = new HashMap<>();

        // prepare custom columns
        if (inColumns.isPresent()) {
            columns = inColumns.get();

            boolean isDataId = false;
            for (CustomColumnDto column : columns)
                if (column.getField().equals(COL.DATA_ID)) {
                    isDataId = true;
                    break;
                }

            if (!isDataId) {
                CustomColumnDto colDataId = new CustomColumnDto();
                colDataId.setField(COL.DATA_ID);
                colDataId.setTitle("Id");
                columns.add(colDataId);
            }
        }

        if (bucket.isProtectedData() && !user.isAdminUser())
            queryRule.require(COL.RESERVED_BY, Operator.equal, user.getUsername());

        Map<ResultField, Object> result = new HashMap<>();
        if (count || limit <= 0) {
            Query queryCount = queryRule.applyTo(new Query(bucket.getTableName())
                    .select(COL.COUNT)
                    .from(), paramMap, bucket.getIndexedPaths());
            long total = jdbcTemplate.queryForObject(queryCount.toString(logger, paramMap), paramMap, Long.TYPE);
            result.put(ResultField.TOTAL, total);
        }

        if (limit > 0) {
            Query queryData = queryRule.applyTo(new Query(bucket.getTableName())
                    .selectData(columns, paramMap)
                    .from(), paramMap, bucket.getIndexedPaths())
                    .orderBy(sort, paramMap)
                    .limitPage(paramMap, limit, page);

            if (inColumns.isPresent()) {
                List<Map<String, Object>> dataList = jdbcTemplate.queryForList(queryData.toString(logger, paramMap), paramMap);
                serviceUtils.convertPropertiesColumns(dataList);
                result.put(ResultField.CUSTOM_DATA, dataList);
            } else {
                List<DataDTO> dataList = jdbcTemplate.query(queryData.toString(logger, paramMap), paramMap, new DataRowMapper());
                result.put(ResultField.DATA, dataList);
            }
        }

        return result;
    }

    public int modifyData(User user, Bucket bucket, Optional<List<Long>> dataIdArray, DataModifyDTO dataModifyDto, LogicFilter queryRule) throws IOException, UnexpectedException, ItemNotFoundException, UnknownColumnException, SQLException {

        if (dataIdArray.isPresent()) {
            queryRule.require(COL.DATA_ID, Operator.in, dataIdArray.get());
        }

        if (bucket.isProtectedData() && !user.isAdminUser())
            queryRule.require(COL.RESERVED_BY, Operator.equal, user.getUsername());

        // on request: a row reserved by someone else is in use and stays unchanged (free and own rows change)
        if (Boolean.TRUE.equals(dataModifyDto.getSkipReservedByOthers()))
            queryRule.requireAny(new Object[]{COL.RESERVED, Operator.equal, false},
                    new Object[]{COL.RESERVED_BY, Operator.equal, user.getUsername()});

        // reserving never takes over a row reserved by someone (as reserveData): it has to be released first
        if (Boolean.TRUE.equals(dataModifyDto.getReserved()))
            queryRule.require(COL.RESERVED, Operator.equal, false);

        Map<String, Object> paramMap = new HashMap<>();

        if (dataModifyDto.getTagId() != null)
            paramMap.put(COL.TAG_ID, dataModifyDto.getTagId());

        paramMap.put(COL.MODIFIED_BY, user.getUsername());
        paramMap.put(COL.MODIFIED_AT, new java.sql.Timestamp(new Date().getTime()));

        if (dataModifyDto.getReserved() != null) {
            paramMap.put(COL.RESERVED, dataModifyDto.getReserved());
            if (dataModifyDto.getReserved())
                paramMap.put(COL.RESERVED_BY, user.getUsername());
            else
                paramMap.put(COL.RESERVED_BY, null);
        }

        boolean properties = false;
        if (dataModifyDto.getProperties() != null) {
            paramMap.put(COL.PROPERTIES, serviceUtils.javaObjectToPGObject(dataModifyDto.getProperties()));
            properties = true;
        }

        Query query = queryRule.applyTo(new Query(bucket.getTableName())
                .update()
                .set(paramMap)
                .removeAndSetProperties(!properties, dataModifyDto, paramMap), paramMap, bucket.getIndexedPaths());

        int count = this.jdbcTemplate.update(query.toString(logger, paramMap), paramMap);
        AuditLog.log("data.modify", "bucket={} count={}", bucket.getName(), count);
        return count;
    }

    public List<Long> reserveData(User user, Bucket bucket, LogicFilter queryRule, Integer limit, String sort, String targetOwnerUsername) throws UnknownColumnException, UnexpectedException {

        Map<String, Object> paramMap = new HashMap<>();
        queryRule.require(COL.RESERVED, Operator.equal, false);

        Query selectQuery = queryRule.applyTo(new Query(bucket.getTableName())
                .select(COL.DATA_ID)
                .from(), paramMap, bucket.getIndexedPaths())
                .orderBy(sort, paramMap)
                .limitPage(paramMap, limit, 1)
                .forUpdateSkipLocked();

        List<Long> dataIds;

        TransactionTemplate transactionTemplate = new TransactionTemplate(transactionManager);
        try {
            dataIds = transactionTemplate.execute(paramTransactionStatus -> {
                List<Long> listOfIds = jdbcTemplate.queryForList(selectQuery.toString(logger, paramMap), paramMap, Long.class);
                if (listOfIds.size() > 0) {
                    Map<String, Object> updateNamedParams = new HashMap<>();
                    updateNamedParams.put(COL.RESERVED_BY, targetOwnerUsername);
                    updateNamedParams.put(COL.MODIFIED_BY, user.getUsername());
                    updateNamedParams.put(COL.MODIFIED_AT, new java.sql.Timestamp(new Date().getTime()));
                    updateNamedParams.put(COL.RESERVED, true);

                    Query updateQuery = new Query(bucket.getTableName());
                    try {
                        updateQuery.update()
                                .set(updateNamedParams)
                                .where(COL.DATA_ID, listOfIds, updateNamedParams);
                    } catch (UnknownColumnException e) {
                        throw new IllegalStateException(e);
                    }

                    jdbcTemplate.update(updateQuery.toString(logger, updateNamedParams), updateNamedParams);
                    return listOfIds;
                } else
                    return null;
            });
        } catch (Exception e) {
            throw new UnexpectedException(e);
        }

        // dataIds is null when no row was free to reserve
        AuditLog.log("data.reserve", "bucket={} count={} owner={}", bucket.getName(), dataIds == null ? 0 : dataIds.size(), targetOwnerUsername);
        return dataIds;
    }

    /**
     * The number of free (not reserved) data rows matching the rules. Anyone with access to the bucket may reserve
     * them, so they are counted also in a bucket with protected data, where the user sees only the rows reserved by
     * them.
     */
    public long countFreeData(Bucket bucket, LogicFilter queryRule) throws UnknownColumnException {
        Map<String, Object> paramMap = new HashMap<>();
        queryRule.require(COL.RESERVED, Operator.equal, false);
        Query query = queryRule.applyTo(new Query(bucket.getTableName())
                .select(COL.COUNT)
                .from(), paramMap, bucket.getIndexedPaths());
        Long count = jdbcTemplate.queryForObject(query.toString(logger, paramMap), paramMap, Long.class);
        return count != null ? count : 0;
    }

    /** The last id given out in the bucket (also of rows removed since), 0 before the first row. */
    public long lastDataId(Bucket bucket) {
        Map<String, Object> paramMap = Map.of("table", "\"" + bucket.getTableName() + "\"");
        Long id = jdbcTemplate.queryForObject("SELECT coalesce(pg_sequence_last_value(pg_get_serial_sequence(:table, '"
                + COL.DATA_ID + "')), 0)", paramMap, Long.class);
        return id != null ? id : 0;
    }

    public int deleteDataByIds(User user, Bucket bucket, List<Long> dataIds) throws UnknownColumnException {
        Map<String, Object> paramMap = new HashMap<>();
        Map<String, Object> conditions = new LinkedHashMap<>();
        conditions.put(COL.DATA_ID, dataIds);
        if (bucket.isProtectedData() && !user.isAdminUser())
            conditions.put(COL.RESERVED_BY, user.getUsername());

        Query query = new Query(bucket.getTableName())
                .delete()
                .from()
                .where(conditions, paramMap);

        int count = jdbcTemplate.update(query.toString(logger, paramMap), paramMap);
        AuditLog.log("data.delete", "bucket={} count={}", bucket.getName(), count);
        return count;
    }

    /** Deletes the rows except those reserved by someone else (in use, e.g. by a test). */
    public int deleteDataByIdsNotReservedByOthers(User user, Bucket bucket, List<Long> dataIds) throws UnknownColumnException, InvalidRuleException {
        LogicFilter filter = LogicFilter.of(user.getUsername(), new DataRemoveDTO());
        filter.require(COL.DATA_ID, Operator.in, dataIds);
        filter.requireAny(new Object[]{COL.RESERVED, Operator.equal, false},
                new Object[]{COL.RESERVED_BY, Operator.equal, user.getUsername()});
        return deleteDataByRules(user, bucket, filter);
    }

    public int deleteDataByRules(User user, Bucket bucket, LogicFilter queryRule) throws UnknownColumnException {
        Map<String, Object> paramMap = new HashMap<>();

        if (bucket.isProtectedData() && !user.isAdminUser())
            queryRule.require(COL.RESERVED_BY, Operator.equal, user.getUsername());

        Query query = queryRule.applyTo(new Query(bucket.getTableName())
                .delete()
                .from(), paramMap, bucket.getIndexedPaths());

        int count = jdbcTemplate.update(query.toString(logger, paramMap), paramMap);
        AuditLog.log("data.delete", "bucket={} count={}", bucket.getName(), count);
        return count;
    }

    /**
     * Whether the user may see the data row and its history: in a bucket with protected data, below the role ADMIN,
     * only a row reserved by the user (the history keeps the whole properties of every version, so it is protected
     * as the data). Also false for a row that doesn't exist.
     */
    public boolean canSeeData(User user, Bucket bucket, Long dataId) throws UnknownColumnException {
        Map<String, Object> conditions = new LinkedHashMap<>();
        conditions.put(COL.DATA_ID, dataId);
        if (bucket.isProtectedData() && !user.isAdminUser())
            conditions.put(COL.RESERVED_BY, user.getUsername());

        Map<String, Object> paramMap = new HashMap<>();
        Query query = new Query(bucket.getTableName())
                .select(COL.COUNT)
                .from()
                .where(conditions, paramMap);
        Long count = jdbcTemplate.queryForObject(query.toString(logger, paramMap), paramMap, Long.class);
        return count != null && count > 0;
    }

    public List<Map<String, Object>> getDataHistory(User user, Bucket bucket, Long dataId) throws UnknownColumnException, DataNotFoundException {
        if (!canSeeData(user, bucket, dataId))
            throw new DataNotFoundException(bucket.getName(), dataId);

        Map<String, Object> paramMap = new HashMap<>();

        String[] columns = {COL.ID, COL.TAG_ID, COL.RESERVED, COL.PROPERTIES + " is not null as \"" + COL.PROPERTIES + "\"", COL.MODIFIED_AT, COL.MODIFIED_BY};
        Query query = new Query(bucket.getTableHistoryName())
                .select(columns)
                .from()
                .where(COL.DATA_ID, dataId, paramMap)
                .orderBy(COL.MODIFIED_AT, true);

        List<Map<String, Object>> result = jdbcTemplate.queryForList(query.toString(logger, paramMap), paramMap);

        // clean null properties
        for (Map<String, Object> map : result) {

            // remove null properties items, change value into boolean
            if (!(Boolean) map.get(COL.PROPERTIES)) {
                map.remove(COL.PROPERTIES);
            } else {
                map.replace(COL.PROPERTIES, true); // true means -> properties has been changed
            }

            // remove null tag_id items if previous tag_id is the same
            if (map.get(COL.TAG_ID) == null) {
                map.remove(COL.TAG_ID);
            }

            // remove null locked items
            if (map.get(COL.RESERVED) == null) {
                map.remove(COL.RESERVED);
            }
        }

        return result;
    }

    public List<Map<String, Object>> getDataHistoryProperties(User user, Bucket bucket, Long dataId, List<Long> ids) throws UnexpectedException, UnknownColumnException, DataNotFoundException {
        if (!canSeeData(user, bucket, dataId))
            throw new DataNotFoundException(bucket.getName(), dataId);

        Map<String, Object> conditions = new LinkedHashMap<>();
        Map<String, Object> namedParameters = new HashMap<>();

        String[] columns = {COL.ID, COL.PROPERTIES + "::varchar"};

        conditions.put(COL.DATA_ID, dataId);
        conditions.put(COL.ID, ids);

        Query query = new Query(bucket.getTableHistoryName())
                .select(columns)
                .from()
                .where(conditions, namedParameters)
                .orderBy(COL.ID, true);

        List<Map<String, Object>> result = jdbcTemplate.queryForList(query.toString(logger, namedParameters), namedParameters);
        serviceUtils.convertStringToMap(result, COL.PROPERTIES);
        return result;
    }

    /**
     * Removes the history of one data row; the row must be visible to the user (see {@link #canSeeData}), otherwise
     * DataNotFoundException as for a missing row.
     */
    public int clearDataHistory(User user, Bucket bucket, Long dataId) throws UnknownColumnException, DataNotFoundException {
        if (!canSeeData(user, bucket, dataId))
            throw new DataNotFoundException(bucket.getName(), dataId);

        Map<String, Object> paramMap = new HashMap<>();
        Query query = new Query(bucket.getTableHistoryName())
                .delete()
                .from()
                .where(COL.DATA_ID, dataId, paramMap);

        int count = jdbcTemplate.update(query.toString(logger, paramMap), paramMap);
        AuditLog.log("data.history-clear", "bucket={} id={} count={}", bucket.getName(), dataId, count);
        return count;
    }

    public int clearDataHistory(User user, Bucket bucket, LogicFilter queryRule) throws UnknownColumnException {
        Map<String, Object> paramMap = new HashMap<>();

        if (bucket.isProtectedData() && !user.isAdminUser())
            queryRule.require(COL.RESERVED_BY, Operator.equal, user.getUsername());

        Query selectQuery = queryRule.applyTo(new Query(bucket.getTableName())
                .select(COL.DATA_ID)
                .from(), paramMap, bucket.getIndexedPaths());

        List<Long> listOfIds = jdbcTemplate.queryForList(selectQuery.toString(logger, paramMap), paramMap, Long.class);
        if (listOfIds.size() > 0) {
            Query query = new Query(bucket.getTableHistoryName())
                    .delete()
                    .from()
                    .where(COL.DATA_ID, listOfIds, paramMap);

            jdbcTemplate.update(query.toString(logger, paramMap), paramMap);
            AuditLog.log("data.history-clear", "bucket={} count={}", bucket.getName(), listOfIds.size());
            return listOfIds.size();
        }
        return 0;
    }
 }
