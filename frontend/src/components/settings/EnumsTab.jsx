import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import EnumsContext from "../../context/enums/EnumsContext";
import {getEnumMapper} from "../../utils/NullValueMappers";
import ClassesContext from "../../context/classes/ClassesContext";
import ColumnsContext from "../../context/columns/ColumnsContext";
import FiltersContext from "../../context/filters/FiltersContext";
import TasksContext from "../../context/tasks/TasksContext";
import MasterDetail from "../utils/MasterDetail";
import {hasEnum, notUsedBy, usedInTab, useJobs} from "../utils/Usage";
import EnumItems, {enumProblem} from "../utils/EnumItems";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'iconsEnabled', 'items'];
const DETAILS = [
    NAME_FIELD,
    DESCRIPTION_FIELD,
    {title: 'Icons enabled', field: 'iconsEnabled', type: 'boolean', help: 'Every item has an icon.'}
];
const EMPTY = {name: '', iconsEnabled: false, ...getEnumMapper()};

export default function EnumsTab() {

    const {enums, fetchEnums, addEnum, editEnum, removeEnum} = useContext(EnumsContext);
    const {classes, fetchClasses} = useContext(ClassesContext);
    const {columns, fetchColumns} = useContext(ColumnsContext);
    const {filters, fetchFilters} = useContext(FiltersContext);
    const {tasks, fetchTasks} = useContext(TasksContext);
    const [jobs, fetchJobs] = useJobs();
    useLoaded(enums, fetchEnums);
    useLoaded(classes, fetchClasses);
    useLoaded(columns, fetchColumns);
    useLoaded(filters, fetchFilters);
    useLoaded(tasks, fetchTasks);

    const {save, remove, messageBox} = useItemRequests({
        path: 'enums', fields: FIELDS, getMapper: getEnumMapper,
        onAdded: addEnum, onEdited: editEnum, onRemoved: removeEnum
    });

    const uses = ({configuration}, item) => hasEnum(configuration?.properties, item);
    const usedBy = [
        {type: 'Class', page: 'classes', data: classes, uses: ({configuration}, item) => hasEnum(configuration, item)},
        {type: 'Columns', page: 'columns', data: columns, uses},
        {type: 'Filter', page: 'filters', data: filters, uses},
        {type: 'Task', page: 'tasks', data: tasks, uses},
        {type: 'Job', page: 'jobs', data: jobs, uses: ({properties}, item) => hasEnum(properties, item)}
    ];

    return (
        <>
            <MasterDetail
                title="Enums"
                help="An enum is the list of the values a property can have, each with a text or an icon to show. In the data the value is chosen from the list instead of being typed."
                itemName="enum"
                tableKey={getProjectTableKey('settings-enums')}
                data={enums}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="items"
                notUsed={notUsedBy(usedBy, 'Not used by any property')}
                split={['details', 'items']}
                tabs={[
                    detailsTab(DETAILS),
                    {
                        key: 'items', label: 'Items',
                        count: item => item.items.length,
                        problem: enumProblem,
                        render: ({item, editing, change}) =>
                            <EnumItems items={item.items} iconsEnabled={item.iconsEnabled === true} readOnly={!editing}
                                       onChange={items => change({items})}/>
                    },
                    usedInTab(usedBy)
                ]}
                onRefresh={() => [fetchEnums, fetchClasses, fetchColumns, fetchFilters, fetchTasks, fetchJobs].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
