package pl.databucket.server.service;

import org.modelmapper.ModelMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import pl.databucket.server.dto.TagDto;
import pl.databucket.server.entity.Bucket;
import pl.databucket.server.entity.DataClass;
import pl.databucket.server.entity.DataFilter;
import pl.databucket.server.entity.Tag;
import pl.databucket.server.entity.Task;
import pl.databucket.server.entity.TaskSchedule;
import pl.databucket.server.exception.ItemAlreadyExistsException;
import pl.databucket.server.exception.ItemAlreadyUsedException;
import pl.databucket.server.exception.ItemNotFoundException;
import pl.databucket.server.exception.ModifyByNullEntityIdException;
import pl.databucket.server.logging.AuditLog;
import pl.databucket.server.repository.BucketRepository;
import pl.databucket.server.repository.DataClassRepository;
import pl.databucket.server.repository.DataFilterRepository;
import pl.databucket.server.repository.TagRepository;
import pl.databucket.server.repository.TaskRepository;
import pl.databucket.server.repository.TaskScheduleRepository;

import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;


@Service
@Transactional
public class TagService {

    @Autowired
    private ModelMapper modelMapper;

    @Autowired
    private TagRepository tagRepository;

    @Autowired
    private BucketRepository bucketRepository;

    @Autowired
    private DataClassRepository dataClassRepository;

    @Autowired
    private DataFilterRepository dataFilterRepository;

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private TaskScheduleRepository taskScheduleRepository;

    public TagDto createTag(TagDto tagDto) throws ItemAlreadyExistsException {
        if (tagRepository.existsByNameAndDeleted(tagDto.getName(), false))
            throw new ItemAlreadyExistsException(Tag.class, tagDto.getName());

        Tag tag = new Tag();
        tag.setName(tagDto.getName());
        tag.setDescription(tagDto.getDescription());

        if (tagDto.getBucketsIds() != null) {
            List<Bucket> buckets = bucketRepository.findAllByDeletedAndIdIn(false, tagDto.getBucketsIds());
            tag.setBuckets(new HashSet<>(buckets));
        }

        if (tagDto.getClassesIds() != null) {
            List<DataClass> dataClasses = dataClassRepository.findAllByDeletedAndIdIn(false, tagDto.getClassesIds());
            tag.setDataClasses(new HashSet<>(dataClasses));
        }

        modelMapper.map(tagRepository.save(tag), tagDto);
        AuditLog.log("tag.create", "id={} name={}", tag.getId(), tag.getName());
        return tagDto;
    }

    @Transactional(readOnly = true)
    public List<TagDto> getTags() {
        return tagRepository.findAllByDeletedOrderById(false).stream()
                .map(item -> modelMapper.map(item, TagDto.class))
                .collect(Collectors.toList());
    }

    public TagDto modifyTag(TagDto tagDto) throws ItemNotFoundException, ItemAlreadyExistsException, ModifyByNullEntityIdException {
        if (tagDto.getId() == null)
            throw new ModifyByNullEntityIdException(Tag.class);

        Tag tag = tagRepository.findByIdAndDeleted(tagDto.getId(), false);

        if (tag == null)
            throw new ItemNotFoundException(Tag.class, tagDto.getId());

        if (!tag.getName().equals(tagDto.getName()))
            if (tagRepository.existsByNameAndDeleted(tagDto.getName(), false))
                throw new ItemAlreadyExistsException(Tag.class, tagDto.getName());

        tag.setName(tagDto.getName());
        tag.setDescription(tagDto.getDescription());

        if (tagDto.getBucketsIds() != null) {
            List<Bucket> buckets = bucketRepository.findAllByDeletedAndIdIn(false, tagDto.getBucketsIds());
            tag.setBuckets(new HashSet<>(buckets));
        } else
            tag.setBuckets(null);

        if (tagDto.getClassesIds() != null) {
            List<DataClass> dataClasses = dataClassRepository.findAllByDeletedAndIdIn(false, tagDto.getClassesIds());
            tag.setDataClasses(new HashSet<>(dataClasses));
        } else
            tag.setDataClasses(null);

        modelMapper.map(tagRepository.save(tag), tagDto);
        AuditLog.log("tag.modify", "id={} name={}", tag.getId(), tag.getName());
        return tagDto;
    }

    // the tag in rules: {"==": [{"var": "tagId"}, 1]}, {"in": [{"var": "tagId"}, [1, 4]]} of a filter, ["tagId", "==", 1],
    // ["tagId", "in", [1, 4]] of a job, also inside other rules (as DatasetImporter maps them; hasTag in Usage.jsx)
    private static boolean usesTag(Object rules, long tagId) {
        if (rules instanceof Map<?, ?> map)
            return map.values().stream().anyMatch(value -> usesTag(value, tagId));
        if (!(rules instanceof List<?> list))
            return false;
        boolean ofTag = list.stream().anyMatch(item -> item instanceof Map<?, ?> field && "tagId".equals(field.get("var")))
                || (list.size() == 3 && "tagId".equals(list.get(0)));
        return list.stream().anyMatch(item -> (ofTag && isTag(item, tagId)) || usesTag(item, tagId));
    }

    private static boolean isTag(Object value, long tagId) {
        return value instanceof Number id ? id.longValue() == tagId
                : value instanceof List<?> ids && ids.stream().anyMatch(id -> isTag(id, tagId));
    }

    private static boolean setsTag(Task task, long tagId) {
        Map<String, Object> actions = task.getConfiguration() != null ? task.getConfiguration().getActions() : null;
        return actions != null && "modify".equals(actions.get("type")) && Boolean.TRUE.equals(actions.get("setTag"))
                && isTag(actions.get("tagId"), tagId);
    }

    /** The rows with the tag aren't checked: they keep it, and looking for them would read every bucket. */
    public void deleteTag(long tagId) throws ItemNotFoundException, ItemAlreadyUsedException {
        Tag tag = tagRepository.findByIdAndDeleted(tagId, false);

        if (tag == null)
            throw new ItemNotFoundException(Tag.class, tagId);

        Map<String, List<String>> usedByItems = new LinkedHashMap<>();
        List<String> filters = dataFilterRepository.findAllByDeletedOrderById(false).stream()
                .filter(filter -> filter.getConfiguration() != null && usesTag(filter.getConfiguration().getLogic(), tagId))
                .map(DataFilter::getName).toList();
        if (!filters.isEmpty())
            usedByItems.put("filters", filters);

        List<String> tasks = taskRepository.findAllByDeletedOrderById(false).stream()
                .filter(task -> setsTag(task, tagId)).map(Task::getName).toList();
        if (!tasks.isEmpty())
            usedByItems.put("tasks", tasks);

        List<String> jobs = taskScheduleRepository.findAllByDeletedOrderById(false).stream()
                .filter(job -> usesTag(job.getRules(), tagId)).map(TaskSchedule::getName).toList();
        if (!jobs.isEmpty())
            usedByItems.put("jobs", jobs);

        if (!usedByItems.isEmpty())
            throw new ItemAlreadyUsedException("Tag", tag.getName(), usedByItems.toString());

        tag.setBuckets(null);
        tag.setDataClasses(null);

        tag.setDeleted(true);
        tagRepository.save(tag);
        AuditLog.log("tag.delete", "id={} name={}", tag.getId(), tag.getName());
    }
}
