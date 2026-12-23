package pl.databucket.server.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.dto.DataEnumDto;
import pl.databucket.server.entity.DataClass;
import pl.databucket.server.entity.DataColumns;
import pl.databucket.server.entity.DataEnum;
import pl.databucket.server.entity.DataFilter;
import pl.databucket.server.entity.Task;
import pl.databucket.server.entity.TaskSchedule;
import pl.databucket.server.exception.ItemAlreadyExistsException;
import pl.databucket.server.exception.ItemAlreadyUsedException;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.exception.ModifyByNullEntityIdException;
import pl.databucket.server.logging.AuditLog;
import pl.databucket.server.repository.DataClassRepository;
import pl.databucket.server.repository.DataColumnsRepository;
import pl.databucket.server.repository.DataEnumRepository;
import pl.databucket.server.repository.DataFilterRepository;
import pl.databucket.server.repository.TaskRepository;
import pl.databucket.server.repository.TaskScheduleRepository;

import java.util.HashMap;
import java.util.List;
import java.util.Map;


@Service
@Transactional
public class DataEnumService {

    @Autowired
    private DataEnumRepository dataEnumRepository;

    @Autowired
    private DataClassRepository dataClassRepository;

    @Autowired
    private DataColumnsRepository dataColumnsRepository;

    @Autowired
    private DataFilterRepository dataFilterRepository;

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private TaskScheduleRepository taskScheduleRepository;


    public DataEnum createDataEnum(DataEnumDto dataEnumDto) throws ItemAlreadyExistsException {
        if (dataEnumRepository.existsByNameAndDeleted(dataEnumDto.getName(), false))
            throw new ItemAlreadyExistsException(DataEnum.class, dataEnumDto.getName());

        DataEnum dataEnum = new DataEnum();
        dataEnum.setName(dataEnumDto.getName());
        dataEnum.setDescription(dataEnumDto.getDescription());
        dataEnum.setIconsEnabled(dataEnumDto.isIconsEnabled());
        dataEnum.setItems(dataEnumDto.getItems());
        DataEnum saved = dataEnumRepository.save(dataEnum);
        AuditLog.log("enum.create", "id={} name={}", saved.getId(), saved.getName());
        return saved;
    }

    public List<DataEnum> getDataEnums() {
        return dataEnumRepository.findAllByDeletedOrderById(false);
    }

    public DataEnum modifyDataEnum(DataEnumDto dataEnumDto) throws ItemNotFoundException, ItemAlreadyExistsException, ModifyByNullEntityIdException {
        if (dataEnumDto.getId() == null)
            throw new ModifyByNullEntityIdException(DataEnum.class);

        DataEnum dataEnum = dataEnumRepository.findByIdAndDeleted(dataEnumDto.getId(), false);

        if (dataEnum == null)
            throw new ItemNotFoundException(DataEnum.class, dataEnumDto.getId());

        if (!dataEnum.getName().equals(dataEnumDto.getName()))
            if (dataEnumRepository.existsByNameAndDeleted(dataEnumDto.getName(), false))
                throw new ItemAlreadyExistsException(DataEnum.class, dataEnumDto.getName());

        dataEnum.setName(dataEnumDto.getName());
        dataEnum.setDescription(dataEnumDto.getDescription());
        dataEnum.setIconsEnabled(dataEnumDto.isIconsEnabled());
        dataEnum.setItems(dataEnumDto.getItems());
        DataEnum saved = dataEnumRepository.save(dataEnum);
        AuditLog.log("enum.modify", "id={} name={}", saved.getId(), saved.getName());
        return saved;
    }

    // the properties of columns, filters, tasks and jobs; a configuration made with the API may have none
    private static boolean usesEnum(List<Map<String, Object>> properties, int enumId) {
        return properties != null && properties.stream()
                .anyMatch(property -> property.get("enumId") instanceof Number id && id.intValue() == enumId);
    }

    public void deleteDataEnum(int dataEnumId) throws ItemNotFoundException, ItemAlreadyUsedException {
        DataEnum dataEnum = dataEnumRepository.findByIdAndDeleted(dataEnumId, false);

        if (dataEnum == null)
            throw new ItemNotFoundException(DataEnum.class, dataEnumId);

        Map<String, List<String>> usedByItems = new HashMap<>();

        List<String> classes = dataClassRepository.findAllByDeletedOrderById(false).stream()
                .filter(item -> item.getConfiguration() != null && item.getConfiguration().stream()
                        .anyMatch(property -> property.getEnumId() != null && property.getEnumId() == dataEnumId))
                .map(DataClass::getName).toList();
        if (!classes.isEmpty())
            usedByItems.put("classes", classes);

        List<String> columns = dataColumnsRepository.findAllByDeletedOrderById(false).stream()
                .filter(item -> item.getConfiguration() != null && usesEnum(item.getConfiguration().getProperties(), dataEnumId))
                .map(DataColumns::getName).toList();
        if (!columns.isEmpty())
            usedByItems.put("columns", columns);

        List<String> filters = dataFilterRepository.findAllByDeletedOrderById(false).stream()
                .filter(item -> item.getConfiguration() != null && usesEnum(item.getConfiguration().getProperties(), dataEnumId))
                .map(DataFilter::getName).toList();
        if (!filters.isEmpty())
            usedByItems.put("filters", filters);

        List<String> tasks = taskRepository.findAllByDeletedOrderById(false).stream()
                .filter(item -> item.getConfiguration() != null && usesEnum(item.getConfiguration().getProperties(), dataEnumId))
                .map(Task::getName).toList();
        if (!tasks.isEmpty())
            usedByItems.put("tasks", tasks);

        List<String> jobs = taskScheduleRepository.findAllByDeletedOrderById(false).stream()
                .filter(item -> usesEnum(item.getProperties(), dataEnumId))
                .map(TaskSchedule::getName).toList();
        if (!jobs.isEmpty())
            usedByItems.put("jobs", jobs);

        if (usedByItems.size() > 0)
            throw new ItemAlreadyUsedException("Enum", dataEnum.getName(), usedByItems.toString());

        dataEnum.setDeleted(true);
        dataEnumRepository.save(dataEnum);
        AuditLog.log("enum.delete", "id={} name={}", dataEnum.getId(), dataEnum.getName());
    }

}
