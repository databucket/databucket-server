package pl.databucket.server.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.ExampleObject;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.databucket.server.configuration.OpenApiConfiguration;
import pl.databucket.server.dto.*;
import pl.databucket.server.entity.Bucket;
import pl.databucket.server.entity.User;
import pl.databucket.server.exception.*;
import pl.databucket.server.response.GetDataResponse;
import pl.databucket.server.response.MessageResponse;
import pl.databucket.server.response.ReserveDataResponse;
import pl.databucket.server.service.BucketService;
import pl.databucket.server.service.UserService;
import pl.databucket.server.service.data.filter.LogicFilter;
import pl.databucket.server.service.data.*;
import pl.databucket.server.service.data.generator.DataGenerateService;

import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

@Tag(name = "Data", description = "Creating, reading, reserving, modifying and removing data in a bucket. "
        + "Requires the AGENT role or higher and access to the bucket; removing rows requires ROBOT or higher.")
@SecurityRequirement(name = OpenApiConfiguration.BEARER)
@CrossOrigin(origins = "*", allowedHeaders = "*")
@RequestMapping("/api/bucket/{bucketName}")
@RestController
public class DataController {

    // Swagger descriptions shared by the operations
    private static final String BUCKET_NAME = "Bucket name, as in the project settings";
    private static final String IDS = "Data ids, comma-separated";
    private static final String NOT_FOUND = "Not found - the bucket doesn't exist or the user has no access to it";
    private static final String INVALID_RULES = "Bad request - invalid rules, see https://github.com/databucket/databucket-server/wiki/Rules";
    private static final String LIMIT_GET = "Number of data rows per page. 0 returns only the total number of matching rows.";
    private static final String SORT = "Sort order: a field or property, e.g. id, desc(id), asc($.name), or random";

    private final ExceptionFormatter exceptionFormatter = new ExceptionFormatter(DataController.class);

    @Autowired
    private DataService dataService;

    @Autowired
    private BucketService bucketService;

    @Autowired
    private UserService userService;

    @Autowired
    private DataGenerateService generateService;


    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Insert a data row", description = "Inserts one data row and returns it with its id. "
            + "With reserved = true the row is reserved by the signed-in user.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "201", description = "Created - the inserted data row",
                    content = @Content(schema = @Schema(implementation = DataDTO.class))),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - the tagId doesn't exist"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PostMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> insertData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The data row", required = true)
            @RequestBody DataCreateDTO dataCreateDTO) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                DataDTO dataDTO = dataService.createData(user, bucket, dataCreateDTO);
                return new ResponseEntity<>(dataDTO, HttpStatus.CREATED);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            if (e.getMessage().contains("is not present in table \"tags\""))
                return exceptionFormatter.customException(new ItemNotFoundException(pl.databucket.server.entity.Tag.class, dataCreateDTO.getTagId()), HttpStatus.NOT_ACCEPTABLE);
            else
                return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Insert many data rows", description = "Inserts a list of data rows in one call. "
            + "The response has no body; to get the rows, search for them by rules.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "201", description = "Created"),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - a tagId doesn't exist"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PostMapping(value = {"/multi"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> insertMultiData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The data rows", required = true)
            @RequestBody List<DataCreateDTO> dataList) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                dataService.createData(user, bucket, dataList);
                return new ResponseEntity<>(HttpStatus.CREATED);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Generate random data rows", description = "Generates up to "
            + DataGenerateService.MAX_ROWS + " data rows on the server from a generator per property and inserts "
            + "them in one batch (all rows or none). {n} in a text generator is the number of the row; by default it "
            + "continues after the last id of the bucket, so it stays unique between calls. Returns the number of rows, "
            + "the range of {n} and the first " + DataGenerateService.SAMPLE + " rows. With preview = true nothing is "
            + "inserted and the first rows (at most " + DataGenerateService.PREVIEW_ROWS + ") are returned.")
    @ApiResponses(value = {
            @ApiResponse(responseCode = "201", description = "Created - the rows are inserted",
                    content = @Content(schema = @Schema(implementation = DataGenerateService.Generated.class))),
            @ApiResponse(responseCode = "200", description = "OK - the preview, nothing inserted",
                    content = @Content(schema = @Schema(implementation = DataGenerateService.Generated.class))),
            @ApiResponse(responseCode = "400", description = "Bad request - an invalid generator or count, or a tagId "
                    + "that doesn't exist; the message says what to change"),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PostMapping(value = "/generate", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> generateData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = "True only generates the first rows, without inserting them")
            @RequestParam(required = false, defaultValue = "false") boolean preview,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The generators and the number of rows",
                    required = true)
            @RequestBody DataGenerateDTO request) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (!bucketService.hasUserAccessToBucket(bucket, user))
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
            if (preview)
                return new ResponseEntity<>(generateService.preview(bucket, request), HttpStatus.OK);
            return new ResponseEntity<>(generateService.generate(user, bucket, request), HttpStatus.CREATED);
        } catch (IllegalArgumentException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }


    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Modify data rows by ids", description = "Changes the given items of the data rows; "
            + "items left out stay unchanged. 'rules' are ignored here. With reserved = true only the rows that "
            + "are not reserved yet are changed (a row reserved by someone has to be released first).")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK - the number of modified rows",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = MessageResponse.class),
                            examples = @ExampleObject(value = "{\n\t\"message\": \"Modified 3 data row(s)\"\n}")
                    )
            ),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - the tagId doesn't exist, or a property to change is empty"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PatchMapping(value = {"/{ids}"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> modifyData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = IDS, example = "1,2,3", required = true)
            @PathVariable Optional<List<Long>> ids,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The changes", required = true)
            @RequestBody DataModifyDTO dataModifyDTO) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                int count = dataService.modifyData(user, bucket, ids, dataModifyDTO, LogicFilter.of(user.getUsername(), dataModifyDTO));
                return new ResponseEntity<>(new MessageResponse("Modified " + count + " data row(s)"), HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            if (Objects.requireNonNull(e.getMessage()).contains("is not present in table \"tags\""))
                return exceptionFormatter.customException(new ItemNotFoundException(pl.databucket.server.entity.Tag.class, dataModifyDTO.getTagId()), HttpStatus.NOT_ACCEPTABLE);
            else if (e.getMessage().contains("cannot cast jsonb null"))
                return exceptionFormatter.customException("Failed to operate on an empty property!", HttpStatus.NOT_ACCEPTABLE);
            else
                return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (InvalidRuleException | UnknownColumnException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Modify data rows by rules", description = "Changes the given items of all data rows "
            + "matching the rules; items left out stay unchanged. At least one rule is required. With reserved = true "
            + "only the rows that are not reserved yet are changed (a row reserved by someone has to be released first).")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK - the number of modified rows",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = MessageResponse.class),
                            examples = @ExampleObject(value = "{\n\t\"message\": \"Modified 3 data row(s)\"\n}")
                    )
            ),
            @ApiResponse(responseCode = "400", description = INVALID_RULES),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - no rules, the tagId doesn't exist, or a property to change is empty"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PatchMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> modifyData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The changes and the rules", required = true)
            @RequestBody DataModifyDTO dataModifyDTO) {

        if ((dataModifyDTO.getConditions() == null || dataModifyDTO.getConditions().size() == 0)
                && (dataModifyDTO.getRules() == null || dataModifyDTO.getRules().size() == 0)
                && dataModifyDTO.getLogic() == null)
            return new ResponseEntity<>(new MessageResponse("Can not modify data without any rules!"), HttpStatus.NOT_ACCEPTABLE);

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                int count = dataService.modifyData(user, bucket, Optional.empty(), dataModifyDTO, LogicFilter.of(user.getUsername(), dataModifyDTO));
                return new ResponseEntity<>(new MessageResponse("Modified " + count + " data row(s)"), HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            if (Objects.requireNonNull(e.getMessage()).contains("is not present in table \"tags\""))
                return exceptionFormatter.customException(new ItemNotFoundException(pl.databucket.server.entity.Tag.class, dataModifyDTO.getTagId()), HttpStatus.NOT_ACCEPTABLE);
            else if (e.getMessage().contains("cannot cast jsonb null"))
                return exceptionFormatter.customException("Failed to operate on an empty property!", HttpStatus.NOT_ACCEPTABLE);
            else
                return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (InvalidRuleException | UnknownColumnException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }


    // PUT: the method of the modifications before 3.26.0, kept for the clients and scripts that use it

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Modify data rows by ids (PUT)", deprecated = true,
            description = "The same as PATCH /api/bucket/{bucketName}/{ids}, kept for older clients: use PATCH.")
    @PutMapping(value = {"/{ids}"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> modifyDataByPut(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = IDS, example = "1,2,3", required = true)
            @PathVariable Optional<List<Long>> ids,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The changes", required = true)
            @RequestBody DataModifyDTO dataModifyDTO) {
        return modifyData(bucketName, ids, dataModifyDTO);
    }

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Modify data rows by rules (PUT)", deprecated = true,
            description = "The same as PATCH /api/bucket/{bucketName}, kept for older clients: use PATCH.")
    @PutMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> modifyDataByPut(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The changes and the rules", required = true)
            @RequestBody DataModifyDTO dataModifyDTO) {
        return modifyData(bucketName, dataModifyDTO);
    }

    @Operation(summary = "Get data rows by ids", description = "Returns the data rows with the given ids. "
            + "For a single id that exists the response is one object, otherwise a list (ids that don't exist are skipped).")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK - one data row, or a list of data rows",
                    content = @Content(schema = @Schema(implementation = DataDTO.class))
            ),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PreAuthorize("hasRole('AGENT')")
    @GetMapping(value = {"/{ids}"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> getData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = IDS, example = "1,2,3", required = true)
            @PathVariable List<Long> ids) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                List<DataDTO> dataDtoList = dataService.getData(user, bucket, ids);
                if (ids.size() == 1 && dataDtoList.size() == 1)
                    return new ResponseEntity<>(dataDtoList.get(0), HttpStatus.OK);
                else
                    return new ResponseEntity<>(dataDtoList, HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (Exception ee) {
            return exceptionFormatter.defaultException(ee);
        }
    }


    @Operation(summary = "Remove data rows by ids", description = "Removes the data rows with the given ids, "
            + "together with their history.")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK - the number of removed rows",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = MessageResponse.class),
                            examples = @ExampleObject(value = "{\n\t\"message\": \"Removed 3 data row(s)\"\n}")
                    )
            ),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PreAuthorize("hasRole('ROBOT')")
    @DeleteMapping(value = {"/{ids}"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> deleteData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = IDS, example = "1,2,3", required = true)
            @PathVariable List<Long> ids,
            @Parameter(description = "True leaves out the rows reserved by someone else (in use, e.g. by a test); the number of removed rows tells how many were deleted")
            @RequestParam(required = false, defaultValue = "false") boolean skipReservedByOthers) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                int count = skipReservedByOthers ? dataService.deleteDataByIdsNotReservedByOthers(user, bucket, ids)
                        : dataService.deleteDataByIds(user, bucket, ids);
                return new ResponseEntity<>(new MessageResponse("Removed " + count + " data row(s)"), HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (Exception ee) {
            return exceptionFormatter.defaultException(ee);
        }
    }

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Get data rows by rules", description = "Returns the data rows matching the rules, one page "
            + "at a time (by default only 1 row). Without rules all rows match. Without 'columns' the rows are in 'data'; "
            + "with 'columns' only the chosen fields and properties are returned, in 'customData'.")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK",
                    content = @Content(schema = @Schema(implementation = GetDataResponse.class))
            ),
            @ApiResponse(responseCode = "400", description = INVALID_RULES),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - a property in the rules can't be compared (e.g. it is empty)"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PostMapping(value = "/get", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> getData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = "Page number, starting from 1", example = "1")
            @RequestParam(required = false, defaultValue = "1") Integer page,
            @Parameter(description = LIMIT_GET, example = "10")
            @RequestParam(required = false, defaultValue = "1") Integer limit,
            @Parameter(description = SORT, example = "desc(id)")
            @RequestParam(required = false, defaultValue = "id") String sort,
            @Parameter(description = "Whether to count all the rows matching the rules ('total' and 'totalPages'). "
                    + "Not counted by default: counting reads every matching row, which takes time when many rows "
                    + "match. true adds 'total' and 'totalPages' to the response. A limit of 0 always counts.",
                    example = "true")
            @RequestParam(required = false, defaultValue = "false") boolean count,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The rules and, optionally, the columns", required = true)
            @RequestBody DataGetDTO dataGetDTO) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            GetDataResponse response = new GetDataResponse();
            response.setLimit(limit);
            if (limit > 0) {
                response.setPage(page);
                response.setSort(sort);
            }

            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                LogicFilter queryRule = LogicFilter.of(user.getUsername(), dataGetDTO);
                Map<ResultField, Object> result = dataService.getData(user, bucket, Optional.ofNullable(dataGetDTO.getColumns()), queryRule, page, limit, sort, count);

                // counted only on request (count=true) or for a limit of 0
                if (result.containsKey(ResultField.TOTAL)) {
                    long total = (long) result.get(ResultField.TOTAL);
                    response.setTotal(total);
                    if (limit > 0)
                        response.setTotalPages((int) Math.ceil(total / (float) limit));
                }
                if (result.containsKey(ResultField.DATA))
                    response.setData((List<DataDTO>) result.get(ResultField.DATA));
                else
                    response.setCustomData(result.get(ResultField.CUSTOM_DATA));

                if (response.getData() == null && response.getCustomData() == null && limit > 0)
                    response.setMessage("No data matches the rules!");

                return new ResponseEntity<>(response, HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            if (Objects.requireNonNull(e.getMessage()).contains("cannot cast jsonb null"))
                return exceptionFormatter.customException("Failed to operate on an empty property!", HttpStatus.NOT_ACCEPTABLE);
            else
                return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (InvalidRuleException | UnknownColumnException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception ee) {
            return exceptionFormatter.defaultException(ee);
        }
    }

    @PreAuthorize("hasRole('AGENT')")
    @Operation(summary = "Reserve data rows by rules", description = "Reserves free (not reserved) data rows matching "
            + "the rules and returns them. Rows taken at the same moment by another client are skipped, so parallel "
            + "tests never get the same row. When nothing is free, 'reserved' is 0 and there is a message.")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK",
                    content = @Content(schema = @Schema(implementation = ReserveDataResponse.class))
            ),
            @ApiResponse(responseCode = "400", description = INVALID_RULES),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - the limit is negative, or a property in the rules can't be compared"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @PostMapping(value = {"/reserve"}, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> reserveData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @Parameter(description = "Number of data rows to reserve; 0 reserves nothing and only counts the free rows matching the rules (available)", example = "1")
            @RequestParam(required = false, defaultValue = "1") Integer limit,
            @Parameter(description = SORT, example = "random")
            @RequestParam(required = false, defaultValue = "id") String sort,
            @Parameter(description = "Whether to count the free rows still matching the rules ('available'). Not "
                    + "counted by default: counting reads all of them, which takes time when many rows match. true adds "
                    + "'available' to the response. A limit of 0 always counts.", example = "true")
            @RequestParam(required = false, defaultValue = "false") boolean count,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The rules", required = true)
            @RequestBody DataReserveDTO dataReserveDTO) {

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        if (limit < 0)
            return exceptionFormatter.customException("The limit must not be negative!", HttpStatus.NOT_ACCEPTABLE);

        try {
            ReserveDataResponse response = new ReserveDataResponse();
            response.setLimit(limit);
            response.setSort(sort);

            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                String targetOwnerUsername = user.getUsername();
                if (user.isAdminUser() && dataReserveDTO.getTargetOwnerUsername() != null)
                    targetOwnerUsername = dataReserveDTO.getTargetOwnerUsername();

                LogicFilter queryRule = LogicFilter.of(user.getUsername(), dataReserveDTO);
                // limit 0: only counts the free rows
                List<Long> dataIds = limit > 0 ? dataService.reserveData(user, bucket, queryRule, limit, sort, targetOwnerUsername) : null;
                if (dataIds != null && dataIds.size() > 0)
                    response.setReserved(dataIds.size());
                else
                    response.setReserved(0);

                // all free rows, also in a bucket with protected data (where the user sees only their own rows);
                // skipped on request, as it reads every matching row (limit 0 is the request for the count)
                if (count || limit == 0)
                    response.setAvailable(dataService.countFreeData(bucket, queryRule));

                if (dataIds != null && dataIds.size() > 0) {
                    List<DataDTO> dataDTOList = dataService.getData(user, bucket, dataIds);
                    response.setData(dataDTOList);
                } else if (limit > 0)
                    response.setMessage("No data matches the rules!");

                return new ResponseEntity<>(response, HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            if (Objects.requireNonNull(e.getMessage()).contains("cannot cast jsonb null"))
                return exceptionFormatter.customException("Failed to operate on an empty property!", HttpStatus.NOT_ACCEPTABLE);
            else
                return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (InvalidRuleException | UnknownColumnException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception ee) {
            return exceptionFormatter.defaultException(ee);
        }
    }


    @PreAuthorize("hasRole('ROBOT')")
    @Operation(summary = "Remove data rows by rules", description = "Removes all data rows matching the rules, "
            + "together with their history. At least one rule is required.")
    @ApiResponses(value = {
            @ApiResponse(
                    responseCode = "200",
                    description = "OK - the number of removed rows",
                    content = @Content(
                            mediaType = MediaType.APPLICATION_JSON_VALUE,
                            schema = @Schema(implementation = MessageResponse.class),
                            examples = @ExampleObject(value = "{\n\t\"message\": \"Removed 3 data row(s)\"\n}")
                    )
            ),
            @ApiResponse(responseCode = "400", description = INVALID_RULES),
            @ApiResponse(responseCode = "404", description = NOT_FOUND),
            @ApiResponse(responseCode = "406", description = "Not acceptable - no rules, or a property in the rules can't be compared"),
            @ApiResponse(responseCode = "500", description = "Internal server error")
    })
    @DeleteMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> deleteData(
            @Parameter(description = BUCKET_NAME, required = true)
            @PathVariable String bucketName,
            @io.swagger.v3.oas.annotations.parameters.RequestBody(description = "The rules", required = true)
            @RequestBody DataRemoveDTO dataRemoveDTO) {

        if ((dataRemoveDTO.getConditions() == null || dataRemoveDTO.getConditions().size() == 0)
                && (dataRemoveDTO.getRules() == null || dataRemoveDTO.getRules().size() == 0)
                && dataRemoveDTO.getLogic() == null)
            return new ResponseEntity<>(new MessageResponse("Can not remove data without any rules!"), HttpStatus.NOT_ACCEPTABLE);

        Bucket bucket = bucketService.getBucket(bucketName);
        if (bucket == null)
            return exceptionFormatter.customException(new BucketNotFoundException(bucketName), HttpStatus.NOT_FOUND);

        try {
            User user = userService.getCurrentUser();
            if (bucketService.hasUserAccessToBucket(bucket, user)) {
                int count = dataService.deleteDataByRules(user, bucket, LogicFilter.of(user.getUsername(), dataRemoveDTO));
                return new ResponseEntity<>(new MessageResponse("Removed " + count + " data row(s)"), HttpStatus.OK);
            } else
                return exceptionFormatter.customException(new NoAccessToBucketException(bucketName), HttpStatus.NOT_FOUND);
        } catch (DataIntegrityViolationException e) {
            if (e.getMessage().contains("cannot cast jsonb null"))
                return exceptionFormatter.customException("Failed to operate on an empty property!", HttpStatus.NOT_ACCEPTABLE);
            else
                return exceptionFormatter.customException(e, HttpStatus.NOT_ACCEPTABLE);
        } catch (InvalidRuleException | UnknownColumnException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception ee) {
            return exceptionFormatter.defaultException(ee);
        }
    }
}
