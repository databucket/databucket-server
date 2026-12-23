import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import BucketsContext from "../../context/buckets/BucketsContext";
import ClassesContext from "../../context/classes/ClassesContext";
import FiltersContext from "../../context/filters/FiltersContext";
import TagsContext from "../../context/tags/TagsContext";
import TasksContext from "../../context/tasks/TasksContext";
import {getTagMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import {hasTag, notAvailable, notUsedBy, usedInTab, useJobs} from "../utils/Usage";
import {BUCKET_COLUMNS, linkedTab, NAME_COLUMNS} from "../utils/LinkedItems";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'bucketsIds', 'classesIds'];
const DETAILS = [
    {title: 'Id', field: 'id', editable: false, existing: true, help: 'The id of the tag in the API.'},
    NAME_FIELD,
    DESCRIPTION_FIELD
];
const EMPTY = {name: '', ...getTagMapper()};

export default function TagsTab() {

    const {tags, fetchTags, addTag, editTag, removeTag} = useContext(TagsContext);
    const {buckets, fetchBuckets, notifyBuckets} = useContext(BucketsContext);
    const {classes, fetchClasses} = useContext(ClassesContext);
    useLoaded(tags, fetchTags);
    useLoaded(buckets, fetchBuckets);
    const {filters, fetchFilters} = useContext(FiltersContext);
    const {tasks, fetchTasks} = useContext(TasksContext);
    const [jobs, fetchJobs] = useJobs();
    useLoaded(classes, fetchClasses);
    useLoaded(filters, fetchFilters);
    useLoaded(tasks, fetchTasks);

    const {save, remove, messageBox} = useItemRequests({
        path: 'tags', fields: FIELDS, getMapper: getTagMapper,
        onAdded: tag => {
            addTag(tag);
            notifyBuckets('TAG', tag.id, tag.bucketsIds);
        },
        onEdited: tag => {
            editTag(tag);
            notifyBuckets('TAG', tag.id, tag.bucketsIds);
        },
        onRemoved: id => {
            removeTag(id);
            notifyBuckets('TAG', id, []);
        }
    });

    const setsTag = ({configuration}, {id}) => {
        const actions = configuration?.actions;
        return actions?.type === 'modify' && actions.setTag === true && actions.tagId === id;
    };
    const usedBy = [
        {type: 'Filter', page: 'filters', data: filters, uses: ({configuration}, {id}) => hasTag(configuration?.logic, id)},
        {type: 'Task', page: 'tasks', data: tasks, uses: setsTag},
        {type: 'Job', page: 'jobs', data: jobs, uses: ({rules}, {id}) => hasTag(rules, id)}
    ];
    const noBucket = notAvailable(buckets, classes);
    const noUse = notUsedBy(usedBy, 'Not used');

    return (
        <>
            <MasterDetail
                title="Tags"
                help="A tag marks data rows, for example as active, used or to be removed. Rows are then easy to find by their tag, and tasks can set it. Filtering by a tag is faster than by a property."
                itemName="tag"
                tableKey={getProjectTableKey('settings-tags')}
                data={tags}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="availableIn"
                notUsed={tag => noUse(tag) != null ? noBucket(tag) : null}
                split={['details', 'availableIn']}
                combine={[{key: 'availableIn', label: 'Available in', keys: ['classesIds', 'bucketsIds']}]}
                tabs={[
                    detailsTab(DETAILS),
                    linkedTab({field: 'bucketsIds', label: 'Buckets', page: 'buckets', columns: BUCKET_COLUMNS, data: buckets,
                        hint: 'The tag can be used in these buckets.', emptyText: 'No buckets chosen.'}),
                    linkedTab({field: 'classesIds', label: 'Classes', page: 'classes', columns: NAME_COLUMNS, data: classes,
                        hint: 'The tag can be used in every bucket of these classes.', emptyText: 'No classes chosen.'}),
                    usedInTab(usedBy)
                ]}
                onRefresh={() => [fetchTags, fetchBuckets, fetchClasses, fetchFilters, fetchTasks, fetchJobs].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
