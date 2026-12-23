import React, {useContext, useMemo} from "react";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getClassById} from "../../utils/JsonHelper";
import TasksContext from "../../context/tasks/TasksContext";
import BucketsContext from "../../context/buckets/BucketsContext";
import ClassesContext from "../../context/classes/ClassesContext";
import FiltersContext from "../../context/filters/FiltersContext";
import TagsContext from "../../context/tags/TagsContext";
import UsersContext from "../../context/users/UsersContext";
import {getTasksMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import {notAvailable, notUsedBy, usedInTab, useJobs} from "../utils/Usage";
import TaskActions from "../utils/TaskActions";
import {BUCKET_COLUMNS, linkedTab, NAME_COLUMNS} from "../utils/LinkedItems";
import {toOptions} from "../utils/DetailFields";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD, OwnProperties, propertiesCount, useProperties} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'classId', 'filterId', 'configuration', 'bucketsIds', 'classesIds'];
const EMPTY = {
    name: '', filterId: null, bucketsIds: [], classesIds: [], ...getTasksMapper(),
    configuration: {
        properties: [],
        actions: {type: 'remove', setTag: false, tagId: 0, setReserved: false, reserved: false, properties: []}
    }
};

const actionsOf = task => task.configuration.actions ?? {};

/** What the task does: the same controls when edited and when not, then they can't be changed. */
const TaskAction = ({item, dataClass, tags, users, editing, change}) => {
    const actions = actionsOf(item);
    const properties = useProperties(item.configuration.properties, dataClass);
    // those of the buckets and of the class of the task
    const usableTags = useMemo(() => (tags ?? []).filter(tag =>
        (tag.bucketsIds ?? []).some(id => (item.bucketsIds ?? []).includes(id))
        || (tag.classesIds ?? []).includes(Number(item.classId))), [tags, item.bucketsIds, item.classId]);

    return <TaskActions fill savedTask reserveType readOnly={!editing} actions={actions} properties={properties} tags={usableTags}
                        owners={users ?? []}
                        // with the properties of the class, which the actions refer to
                        onChange={newActions => change({configuration: {...item.configuration, properties, actions: newActions}})}/>;
};

export default function TasksTab() {

    const {classes, fetchClasses} = useContext(ClassesContext);
    const {buckets, fetchBuckets} = useContext(BucketsContext);
    const {filters, fetchFilters} = useContext(FiltersContext);
    const {tags, fetchTags} = useContext(TagsContext);
    const {users, fetchUsers} = useContext(UsersContext);
    const [jobs, fetchJobs] = useJobs();
    useLoaded(users, fetchUsers);
    const {tasks, fetchTasks, addTask, editTask, removeTask} = useContext(TasksContext);
    useLoaded(tags, fetchTags);
    useLoaded(classes, fetchClasses);
    useLoaded(buckets, fetchBuckets);
    useLoaded(tasks, fetchTasks);
    useLoaded(filters, fetchFilters);

    const {save, remove, duplicate, messageBox} = useItemRequests({
        path: 'tasks', fields: FIELDS, getMapper: getTasksMapper,
        onAdded: addTask, onEdited: editTask, onRemoved: removeTask
    });

    const details = [
        {title: 'Id', field: 'id', editable: false, existing: true,
            help: 'Runs the task from the API: POST /api/bucket/{bucket}/tasks/{id}/run'},
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Class', field: 'classId', type: 'select', emptyValue: 'none', options: toOptions(classes), page: 'classes',
            help: 'The class whose properties can be chosen in the action.'},
        {title: 'Filter', field: 'filterId', type: 'select', emptyValue: null, options: toOptions(filters), page: 'filters',
            help: 'The task runs on the rows of the filter.'}
    ];
    const usedBy = [{type: 'Job', page: 'jobs', data: jobs, uses: (job, {id}) => job.taskId === id}];
    // a job runs a task only in a bucket where it is available, but one that a job has isn't left over
    const noBucket = notAvailable(buckets, classes);
    const noJob = notUsedBy(usedBy, 'Not used');
    const classOf = item => getClassById(classes, item.classId);

    return (
        <>
            <MasterDetail
                title="Tasks"
                help="A task is a saved action on many data rows at once: modify, remove, clear their history or reserve them. Users run it in the data of a bucket; it can also be run by a job or from the API."
                itemName="task"
                tableKey={getProjectTableKey('settings-tasks')}
                data={tasks}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="availableIn"
                notUsed={task => noJob(task) != null ? noBucket(task) : null}
                split={['details', 'action']}
                combine={[{key: 'availableIn', label: 'Available in', keys: ['classesIds', 'bucketsIds'], row: true}]}
                tabs={[
                    detailsTab(details),
                    {
                        key: 'action', label: 'Action',
                        render: props => classes != null && <TaskAction {...props} dataClass={classOf(props.item)} tags={tags} users={users}/>
                    },
                    {
                        key: 'properties', label: 'Properties',
                        count: item => propertiesCount(item.configuration.properties, classOf(item)),
                        render: ({item, editing, change}) =>
                            <OwnProperties properties={item.configuration.properties} dataClass={classOf(item)} editing={editing}
                                           used={(actionsOf(item).properties ?? []).map(({uuid}) => uuid)}
                                           onChange={properties => change({configuration: {...item.configuration, properties}})}/>
                    },
                    linkedTab({field: 'bucketsIds', label: 'Buckets', page: 'buckets', columns: BUCKET_COLUMNS, data: buckets,
                        hint: 'The task is shown in these buckets.', emptyText: 'No buckets chosen.'}),
                    linkedTab({field: 'classesIds', label: 'Classes', page: 'classes', columns: NAME_COLUMNS, data: classes,
                        hint: 'The task is shown in every bucket of these classes.', emptyText: 'No classes chosen.'}),
                    usedInTab(usedBy)
                ]}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicate}]}
                onRefresh={() => [fetchTasks, fetchClasses, fetchFilters, fetchTags, fetchBuckets, fetchUsers, fetchJobs].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
