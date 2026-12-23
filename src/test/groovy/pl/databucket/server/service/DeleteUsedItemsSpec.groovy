package pl.databucket.server.service

import pl.databucket.server.dto.DataClassItemDto
import pl.databucket.server.dto.DataColumnsConfigDto
import pl.databucket.server.dto.DataFilterConfigDto
import pl.databucket.server.dto.TaskConfigDto
import pl.databucket.server.entity.DataClass
import pl.databucket.server.entity.DataColumns
import pl.databucket.server.entity.DataEnum
import pl.databucket.server.entity.DataFilter
import pl.databucket.server.entity.Tag
import pl.databucket.server.entity.Task
import pl.databucket.server.entity.TaskSchedule
import pl.databucket.server.exception.ItemAlreadyUsedException
import pl.databucket.server.repository.*
import spock.lang.Specification
import spock.lang.Unroll

/** An enum, a class or a tag that something uses can't be deleted; the message says what uses it. */
class DeleteUsedItemsSpec extends Specification {

    static final List<Map<String, Object>> WITH_ENUM = [[path: '$.a', enumId: null], [path: '$.b', enumId: 5], [path: '$.c', enumId: 5]]

    DataEnumRepository enums = Mock()
    DataClassRepository classes = Mock()
    DataColumnsRepository columns = Stub()
    DataFilterRepository filters = Stub()
    TaskRepository tasks = Stub()
    TaskScheduleRepository jobs = Stub()

    private DataEnumService enumService() {
        new DataEnumService(dataEnumRepository: enums, dataClassRepository: classes, dataColumnsRepository: columns,
                dataFilterRepository: filters, taskRepository: tasks, taskScheduleRepository: jobs)
    }

    @Unroll
    def "should refuse to delete an enum used by #expected"() {
        given:
        def used = new DataEnum(id: 5, name: "status")
        enums.findByIdAndDeleted(5, false) >> used
        classes.findAllByDeletedOrderById(false) >> ofClasses
        columns.findAllByDeletedOrderById(false) >> ofColumns
        filters.findAllByDeletedOrderById(false) >> ofFilters
        tasks.findAllByDeletedOrderById(false) >> ofTasks
        jobs.findAllByDeletedOrderById(false) >> ofJobs

        when:
        enumService().deleteDataEnum(5)

        then:
        def e = thrown(ItemAlreadyUsedException)
        e.message.endsWith("already used by items: {" + expected + "}")
        !used.deleted
        0 * enums.save(_)

        where:
        expected         | ofClasses | ofColumns | ofFilters | ofTasks | ofJobs
        "classes=[x]"    | [new DataClass(name: "x", configuration: [new DataClassItemDto(enumId: 5)])] | [] | [] | [] | []
        "columns=[x]"    | [] | [new DataColumns(name: "x", configuration: new DataColumnsConfigDto(properties: WITH_ENUM))] | [] | [] | []
        "filters=[x]"    | [] | [] | [new DataFilter(name: "x", configuration: new DataFilterConfigDto(properties: WITH_ENUM))] | [] | []
        "tasks=[x]"      | [] | [] | [] | [new Task(name: "x", configuration: new TaskConfigDto(properties: WITH_ENUM))] | []
        "jobs=[x]"       | [] | [] | [] | [] | [new TaskSchedule(name: "x", properties: WITH_ENUM)]
    }

    def "should delete an enum that nothing uses, also with configurations without properties"() {
        given:
        def unused = new DataEnum(id: 5, name: "status")
        enums.findByIdAndDeleted(5, false) >> unused
        classes.findAllByDeletedOrderById(false) >> [new DataClass(), new DataClass(configuration: [new DataClassItemDto(enumId: 6)])]
        columns.findAllByDeletedOrderById(false) >> [new DataColumns(), new DataColumns(configuration: new DataColumnsConfigDto())]
        filters.findAllByDeletedOrderById(false) >> [new DataFilter(), new DataFilter(configuration: new DataFilterConfigDto())]
        tasks.findAllByDeletedOrderById(false) >> [new Task(), new Task(configuration: new TaskConfigDto())]
        jobs.findAllByDeletedOrderById(false) >> [new TaskSchedule()]

        when:
        enumService().deleteDataEnum(5)

        then:
        1 * enums.save(unused)
        unused.deleted
    }

    private TagService tagService(TagRepository tags) {
        new TagService(tagRepository: tags, dataFilterRepository: filters, taskRepository: tasks, taskScheduleRepository: jobs)
    }

    private static Task taskOf(Map<String, Object> actions) {
        new Task(name: "x", configuration: new TaskConfigDto(actions: actions))
    }

    private static DataFilter filterOf(Map<String, Object> logic) {
        new DataFilter(name: "x", configuration: new DataFilterConfigDto(logic: logic))
    }

    @Unroll
    def "should refuse to delete a tag used by #what"() {
        given:
        TagRepository tags = Mock()
        def tag = new Tag(id: 4L, name: "used")
        tags.findByIdAndDeleted(4L, false) >> tag
        filters.findAllByDeletedOrderById(false) >> ofFilters
        tasks.findAllByDeletedOrderById(false) >> ofTasks
        jobs.findAllByDeletedOrderById(false) >> ofJobs

        when:
        tagService(tags).deleteTag(4L)

        then:
        def e = thrown(ItemAlreadyUsedException)
        e.message.endsWith("already used by items: {" + expected + "}")
        !tag.deleted
        0 * tags.save(_)

        where:
        what                   | expected      | ofFilters | ofTasks | ofJobs
        "a filter"             | "filters=[x]" | [filterOf(["==": [[var: "tagId"], 4]])] | [] | []
        "a list in a filter"   | "filters=[x]" | [filterOf([and: [["!": [["in": [[var: "tagId"], [1, 4]]]]]]])] | [] | []
        "a task that sets it"  | "tasks=[x]"   | [] | [taskOf([type: "modify", setTag: true, tagId: 4])] | []
        "a rule of a job"      | "jobs=[x]"    | [] | [] | [new TaskSchedule(name: "x", rules: [["tagId", "==", 4]])]
        "a list in a job"      | "jobs=[x]"    | [] | [] | [new TaskSchedule(name: "x", rules: [[or: [["tagId", "in", [1, 4]], ['$.a', "==", 1]]]])]
    }

    def "should delete a tag when its id is only another value"() {
        given:
        TagRepository tags = Mock()
        def tag = new Tag(id: 4L, name: "free")
        tags.findByIdAndDeleted(4L, false) >> tag
        filters.findAllByDeletedOrderById(false) >> [new DataFilter(), filterOf(null),
                                                     filterOf([and: [["==": [[var: '$.a'], 4]], ["==": [[var: "tagId"], 5]]]])]
        tasks.findAllByDeletedOrderById(false) >> [new Task(), taskOf([type: "modify", setTag: false, tagId: 4]),
                                                   taskOf([type: "remove", setTag: true, tagId: 4])]
        jobs.findAllByDeletedOrderById(false) >> [new TaskSchedule(), new TaskSchedule(rules: [["id", "==", 4], ["tagId", "in", [5]]])]

        when:
        tagService(tags).deleteTag(4L)

        then:
        1 * tags.save(tag)
        tag.deleted
    }

    @Unroll
    def "should refuse to delete a class of a task: #how"() {
        given:
        def dataClass = new DataClass(id: 3L, name: "order")
        classes.findByIdAndDeleted(3L, false) >> dataClass
        tasks.findAllByDeletedOrderById(false) >> [new Task(name: "other"), task(dataClass)]
        def service = new DataClassService(dataClassRepository: classes, bucketRepository: Stub(BucketRepository),
                tagRepository: Stub(TagRepository), dataColumnsRepository: columns, dataFilterRepository: filters,
                viewRepository: Stub(ViewRepository), taskRepository: tasks)

        when:
        service.deleteDataClass(3L)

        then:
        def e = thrown(ItemAlreadyUsedException)
        e.message.contains("tasks=[clean]")
        !dataClass.deleted

        where:
        how                             | task
        "available in its buckets"      | { new Task(name: "clean", dataClasses: [it] as Set) }
        "the class of its properties"   | { new Task(name: "clean", dataClass: it) }
    }
}
