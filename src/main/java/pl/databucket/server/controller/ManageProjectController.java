package pl.databucket.server.controller;

import io.swagger.v3.oas.annotations.Hidden;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.databucket.server.dto.ManageProjectDto;
import pl.databucket.server.entity.DatasetImport;
import pl.databucket.server.exception.DatasetInvalidException;
import pl.databucket.server.exception.ExceptionFormatter;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.exception.ModifyByNullEntityIdException;
import pl.databucket.server.exception.ProjectNotEmptyException;
import pl.databucket.server.service.DatasetService;
import pl.databucket.server.service.DeadlockRetry;
import pl.databucket.server.service.ManageProjectService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.Map;

@Hidden
@PreAuthorize("hasRole('SUPER')")
@CrossOrigin(origins = "*", allowedHeaders = "*")
@RequestMapping("/api/manage/projects")
@RestController
public class ManageProjectController {

    private final ExceptionFormatter exceptionFormatter = new ExceptionFormatter(ManageProjectController.class);

    @Autowired
    private ManageProjectService manageProjectService;

    @Autowired
    private DatasetService datasetService;


    @PostMapping
    public ResponseEntity<?> createProject(@Valid @RequestBody ManageProjectDto manageProjectDto) {
        try {
            return new ResponseEntity<>(manageProjectService.createProject(manageProjectDto), HttpStatus.CREATED);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    @GetMapping
    public ResponseEntity<?> getProjects() {
        try {
            return new ResponseEntity<>(manageProjectService.getProjects(), HttpStatus.OK);
        } catch (Exception ee) {
            return exceptionFormatter.defaultException(ee);
        }
    }

    @PutMapping
    public ResponseEntity<?> modifyProject(@Valid @RequestBody ManageProjectDto manageProjectDto) {
        try {
            return new ResponseEntity<>(manageProjectService.modifyProject(manageProjectDto), HttpStatus.OK);
        } catch (ModifyByNullEntityIdException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // what clearing (or deleting) the project removes
    @GetMapping(value = "/{projectId}/content")
    public ResponseEntity<?> getProjectContent(@PathVariable Integer projectId) {
        try {
            return new ResponseEntity<>(manageProjectService.getProjectContent(projectId), HttpStatus.OK);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // the datasets that can be imported into an empty project (e.g. DEMO)
    @GetMapping(value = "/datasets")
    public ResponseEntity<?> getDatasets() {
        try {
            return new ResponseEntity<>(datasetService.getDatasets(), HttpStatus.OK);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // background=true: answers 202 with the import at once (a large dataset takes longer than a proxy may wait), its
    // state comes from GET /{projectId}/dataset-imports/{importId}; without it the answer comes when it's done
    @PostMapping(value = "/{projectId}/datasets/{datasetId}")
    public ResponseEntity<?> importDataset(@PathVariable Integer projectId, @PathVariable String datasetId,
                                           @RequestParam(defaultValue = "false") boolean background) {
        try {
            if (background)
                return new ResponseEntity<>(importDto(datasetService.startImport(projectId, datasetId)), HttpStatus.ACCEPTED);
            return new ResponseEntity<>(Map.of("rows", datasetService.importDataset(projectId, datasetId)), HttpStatus.OK);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (ProjectNotEmptyException e) {
            return exceptionFormatter.customException(e, HttpStatus.CONFLICT);
        } catch (DatasetInvalidException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // a dataset file from a disk (e.g. one exported before), sent as the JSON body; read here, at most 50 MB
    @PostMapping(value = "/{projectId}/dataset", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> importDatasetFile(@PathVariable Integer projectId, HttpServletRequest request,
                                               @RequestParam(defaultValue = "false") boolean background) {
        try {
            if (background)
                return new ResponseEntity<>(importDto(datasetService.startImportFile(projectId, request.getInputStream())), HttpStatus.ACCEPTED);
            return new ResponseEntity<>(Map.of("rows", datasetService.importDatasetFile(projectId, request.getInputStream())), HttpStatus.OK);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (ProjectNotEmptyException e) {
            return exceptionFormatter.customException(e, HttpStatus.CONFLICT);
        } catch (DatasetInvalidException e) {
            return exceptionFormatter.customException(e, HttpStatus.BAD_REQUEST);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // the state of an import started with background=true: RUNNING, DONE (rows) or FAILED (message)
    @GetMapping(value = "/{projectId}/dataset-imports/{importId}")
    public ResponseEntity<?> getDatasetImport(@PathVariable Integer projectId, @PathVariable Long importId) {
        DatasetImport datasetImport = datasetService.getImport(projectId, importId);
        if (datasetImport == null)
            return exceptionFormatter.customException("There is no dataset import " + importId + " in the project " + projectId, HttpStatus.NOT_FOUND);
        return new ResponseEntity<>(importDto(datasetImport), HttpStatus.OK);
    }

    private static Map<String, Object> importDto(DatasetImport datasetImport) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", datasetImport.getId());
        dto.put("projectId", datasetImport.getProjectId());
        dto.put("dataset", datasetImport.getDatasetName());
        dto.put("state", datasetImport.getState());
        dto.put("rows", datasetImport.getRows());
        dto.put("message", datasetImport.getMessage());
        dto.put("startedBy", datasetImport.getStartedBy());
        dto.put("startedAt", datasetImport.getStartedAt());
        dto.put("finishedAt", datasetImport.getFinishedAt());
        return dto;
    }

    // the content of the project as a dataset file (the format of src/main/resources/datasets)
    @GetMapping(value = "/{projectId}/dataset")
    public ResponseEntity<?> exportDataset(@PathVariable Integer projectId) {
        try {
            return ResponseEntity.ok()
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(datasetService.exportDataset(projectId));
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    // removes everything in the project except the project itself and its users
    @PostMapping(value = "/{projectId}/clear")
    public ResponseEntity<?> clearProject(@PathVariable Integer projectId) {
        try {
            DeadlockRetry.run(() -> manageProjectService.clearProject(projectId));
            return new ResponseEntity<>(null, HttpStatus.NO_CONTENT);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

    @DeleteMapping(value = "/{projectId}")
    public ResponseEntity<?> deleteProject(@PathVariable Integer projectId) {
        try {
            DeadlockRetry.run(() -> manageProjectService.deleteProject(projectId));
            return new ResponseEntity<>(null, HttpStatus.NO_CONTENT);
        } catch (ItemNotFoundException e) {
            return exceptionFormatter.customException(e, HttpStatus.NOT_FOUND);
        } catch (ProjectNotEmptyException e) {
            return exceptionFormatter.customException(e, HttpStatus.CONFLICT);
        } catch (Exception e) {
            return exceptionFormatter.defaultException(e);
        }
    }

}
