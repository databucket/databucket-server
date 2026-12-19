import React, {useContext, useMemo} from "react";
import {Box} from "@mui/material";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getClassById} from "../../utils/JsonHelper";
import TasksContext from "../../context/tasks/TasksContext";
import BucketsContext from "../../context/buckets/BucketsContext";
import ClassesContext from "../../context/classes/ClassesContext";
import FiltersContext from "../../context/filters/FiltersContext";
import TagsContext from "../../context/tags/TagsContext";
import {getTasksMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import TaskActions from "../utils/TaskActions";
import ActionPropertiesTable from "../utils/ActionPropertiesTable";
import {BUCKET_COLUMNS, linkedTab, NAME_COLUMNS} from "../utils/LinkedItems";
import {FieldLines, toOptions} from "../utils/DetailFields";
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

const ACTIONS = {remove: 'Remove data', modify: 'Modify data', 'clear history': 'Clear history', reserve: 'Reserve data'};

const actionsOf = task => task.configuration.actions ?? {};

/** What the task does: shown as text and the list of the changed properties, or edited. */
const TaskAction = ({item, dataClass, tags, editing, change}) => {
    const actions = actionsOf(item);
    const properties = useProperties(item.configuration.properties, dataClass);
    // those of the buckets and of the class of the task
    const usableTags = useMemo(() => (tags ?? []).filter(tag =>
        (tag.bucketsIds ?? []).some(id => (item.bucketsIds ?? []).includes(id))
        || (tag.classesIds ?? []).includes(Number(item.classId))), [tags, item.bucketsIds, item.classId]);

    if (editing)
        return <TaskActions fill actions={actions} properties={properties} tags={usableTags}
                            // with the properties of the class, which the actions refer to
                            onChange={newActions => change({configuration: {...item.configuration, properties, actions: newActions}})}/>;

    const modifies = actions.type === 'modify';
    const lines = [{title: 'Action', value: ACTIONS[actions.type] ?? '–'}];
    if (modifies && actions.setTag)
        lines.push({title: 'Set tag', value: (tags ?? []).find(({id}) => id === actions.tagId)?.name ?? '–'});
    if (modifies && actions.setReserved)
        lines.push({title: 'Set reserved', value: actions.reserved ? 'True' : 'False'});
    return (
        <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
            <Box sx={{p: 3, flexShrink: 0}}><FieldLines lines={lines}/></Box>
            {modifies && (actions.properties ?? []).length > 0 &&
                <Box sx={{flex: 1, minHeight: 0}}>
                    <ActionPropertiesTable height="100%" readOnly data={actions.properties} properties={properties} onChange={() => undefined}/>
                </Box>}
        </Box>
    );
};

export default function TasksTab() {

    const {classes, fetchClasses} = useContext(ClassesContext);
    const {buckets, fetchBuckets} = useContext(BucketsContext);
    const {filters, fetchFilters} = useContext(FiltersContext);
    const {tags, fetchTags} = useContext(TagsContext);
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
        {title: 'Class', field: 'classId', type: 'select', emptyValue: 'none', options: toOptions(classes),
            help: 'The class whose properties can be chosen in the action.'},
        {title: 'Filter', field: 'filterId', type: 'select', emptyValue: null, options: toOptions(filters),
            help: 'The task runs on the rows of the filter.'}
    ];
    const classOf = item => getClassById(classes, item.classId);

    return (
        <>
            <MasterDetail
                title="Tasks"
                help="A task is a saved action on many data rows at once: modify, remove or clear their history. Users run it in the data of a bucket; it can also be run by a job or from the API."
                itemName="task"
                tableKey={getProjectTableKey('settings-tasks')}
                data={tasks}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="availableIn"
                split={['details', 'action']}
                combine={[{key: 'availableIn', label: 'Available in', keys: ['classesIds', 'bucketsIds'], row: true}]}
                tabs={[
                    detailsTab(details),
                    {
                        key: 'action', label: 'Action',
                        render: props => classes != null && <TaskAction {...props} dataClass={classOf(props.item)} tags={tags}/>
                    },
                    {
                        key: 'properties', label: 'Properties',
                        count: item => propertiesCount(item.configuration.properties, classOf(item)),
                        render: ({item, editing, change}) =>
                            <OwnProperties properties={item.configuration.properties} dataClass={classOf(item)} editing={editing}
                                           used={(actionsOf(item).properties ?? []).map(({uuid}) => uuid)}
                                           onChange={properties => change({configuration: {...item.configuration, properties}})}/>
                    },
                    linkedTab({field: 'bucketsIds', label: 'Buckets', columns: BUCKET_COLUMNS, data: buckets,
                        hint: 'The task is shown in these buckets.', emptyText: 'No buckets chosen.'}),
                    linkedTab({field: 'classesIds', label: 'Classes', columns: NAME_COLUMNS, data: classes,
                        hint: 'The task is shown in every bucket of these classes.', emptyText: 'No classes chosen.'})
                ]}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicate}]}
                onRefresh={() => [fetchTasks, fetchClasses, fetchFilters, fetchTags, fetchBuckets].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
