import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import ClassesContext from "../../context/classes/ClassesContext";
import EnumsContext from "../../context/enums/EnumsContext";
import {getClassMapper} from "../../utils/NullValueMappers";
import BucketsContext from "../../context/buckets/BucketsContext";
import ColumnsContext from "../../context/columns/ColumnsContext";
import FiltersContext from "../../context/filters/FiltersContext";
import ViewsContext from "../../context/views/ViewsContext";
import TasksContext from "../../context/tasks/TasksContext";
import TagsContext from "../../context/tags/TagsContext";
import MasterDetail from "../utils/MasterDetail";
import {notUsedBy, usedInTab} from "../utils/Usage";
import PropertiesTable from "../utils/PropertiesTable";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'configuration'];
const DETAILS = [NAME_FIELD, DESCRIPTION_FIELD];
const EMPTY = {name: '', ...getClassMapper()};

const propertyOf = ({title, path, type, enumId, uuid}) => ({title, path, type, enumId, uuid});

export default function ClassesTab() {

    const {classes, fetchClasses, addClass, editClass, removeClass} = useContext(ClassesContext);
    const {enums, fetchEnums} = useContext(EnumsContext);
    useLoaded(classes, fetchClasses);
    const {buckets, fetchBuckets} = useContext(BucketsContext);
    const {columns, fetchColumns} = useContext(ColumnsContext);
    const {filters, fetchFilters} = useContext(FiltersContext);
    const {views, fetchViews} = useContext(ViewsContext);
    const {tasks, fetchTasks} = useContext(TasksContext);
    const {tags, fetchTags} = useContext(TagsContext);
    useLoaded(enums, fetchEnums);
    useLoaded(buckets, fetchBuckets);
    useLoaded(columns, fetchColumns);
    useLoaded(filters, fetchFilters);
    useLoaded(views, fetchViews);
    useLoaded(tasks, fetchTasks);
    useLoaded(tags, fetchTags);

    const {save, remove, messageBox} = useItemRequests({
        path: 'classes', fields: FIELDS, getMapper: getClassMapper,
        onAdded: addClass, onEdited: editClass, onRemoved: removeClass
    });

    // the class of its properties, or one of those in whose buckets it is available
    const ofClass = (user, {id}) => user.classId === id;
    const inClass = (user, {id}) => user.classesIds?.includes(id) === true;
    const usedBy = [
        {type: 'Bucket', page: 'buckets', data: buckets, uses: ofClass},
        {type: 'Columns', page: 'columns', data: columns, uses: ofClass},
        {type: 'Filter', page: 'filters', data: filters, uses: ofClass},
        {type: 'View', page: 'views', data: views, uses: inClass},
        {type: 'Task', page: 'tasks', data: tasks, uses: (task, item) => ofClass(task, item) || inClass(task, item)},
        {type: 'Tag', page: 'tags', data: tags, uses: inClass}
    ];

    return (
        <>
            <MasterDetail
                title="Classes"
                help="A class describes the properties, with their types, that similar buckets share. Define them once and use them in columns, filters and tasks. Tags, tasks and views assigned to a class are available in all its buckets."
                itemName="class"
                tableKey={getProjectTableKey('settings-classes')}
                data={classes}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="properties"
                notUsed={notUsedBy(usedBy, 'Not used')}
                split={['details', 'properties']}
                tabs={[
                    detailsTab(DETAILS),
                    {
                        key: 'properties', label: 'Properties',
                        count: item => item.configuration.length,
                        render: ({item, editing, change}) =>
                            <PropertiesTable title="" height="100%" readOnly={!editing} data={item.configuration} enums={enums ?? []}
                                             onChange={properties => change({configuration: properties.map(propertyOf)})}/>
                    },
                    usedInTab(usedBy)
                ]}
                onRefresh={() => [fetchClasses, fetchEnums, fetchBuckets, fetchColumns, fetchFilters, fetchViews, fetchTasks, fetchTags]
                    .forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
