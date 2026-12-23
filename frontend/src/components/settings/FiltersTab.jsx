import React, {useContext, useRef, useState} from "react";
import {Box} from "@mui/material";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getClassById, getObjectLengthStr} from "../../utils/JsonHelper";
import FiltersContext from "../../context/filters/FiltersContext";
import ClassesContext from "../../context/classes/ClassesContext";
import TagsContext from "../../context/tags/TagsContext";
import UsersContext from "../../context/users/UsersContext";
import EnumsContext from "../../context/enums/EnumsContext";
import ViewsContext from "../../context/views/ViewsContext";
import TasksContext from "../../context/tasks/TasksContext";
import MasterDetail from "../utils/MasterDetail";
import {notUsedBy, usedInTab} from "../utils/Usage";
import RulesBuilder, {treeOfLogic, useBuilderConfig} from "../utils/RulesBuilder";
import {toOptions} from "../utils/DetailFields";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD, OwnProperties, propertiesCount, useProperties} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

// the tree is the same logic as the builder draws it
const FIELDS = ['name', 'description', 'classId',
    {field: 'configuration', by: ({properties, logic}) => ({properties: properties ?? [], logic: logic ?? null})}];
const getMapper = () => ({description: '', configuration: {properties: [], logic: null}, classId: 'none'});
const EMPTY = {name: '', ...getMapper()};

// the properties in the rules: they can't be removed
const usedProperties = ({logic}, properties) => {
    const text = JSON.stringify(logic ?? null);
    return properties.filter(({path}) => text.includes(`"prop.${path.replaceAll('.', '*')}"`) || text.includes(`"${path}"`))
        .map(({uuid}) => uuid);
};

const FilterRules = ({item, dataClass, editing, change, tags, users, enums}) => {
    // as when the tab was opened: every change of the rules saves the properties with them, and a new list of the same ones
    // would start the builder again
    const merged = useProperties(item.configuration.properties, dataClass);
    const [properties] = useState(merged);
    const config = useBuilderConfig({properties, tags, users, enums});
    const [startTree] = useState(() => treeOfLogic(item.configuration.logic, item.configuration.tree, config));
    const start = useRef(item.configuration).current;
    return (
        <Box sx={{p: 1}}>
            <RulesBuilder config={config} startTree={startTree}
                          onChange={editing ? ({tree, logic, isStart}) => change({configuration: isStart
                              ? {...start, tree} : {properties, logic, tree}}) : undefined}/>
        </Box>
    );
};

export default function FiltersTab() {

    const {classes, fetchClasses} = useContext(ClassesContext);
    const {tags, fetchTags} = useContext(TagsContext);
    const {users, fetchUsers} = useContext(UsersContext);
    const {enums, fetchEnums} = useContext(EnumsContext);
    const {filters, fetchFilters, addFilter, editFilter, removeFilter} = useContext(FiltersContext);
    const {views, fetchViews} = useContext(ViewsContext);
    const {tasks, fetchTasks} = useContext(TasksContext);
    useLoaded(filters, fetchFilters);
    useLoaded(views, fetchViews);
    useLoaded(tasks, fetchTasks);
    useLoaded(classes, fetchClasses);
    useLoaded(tags, fetchTags);
    useLoaded(users, fetchUsers);
    useLoaded(enums, fetchEnums);

    const {save, remove, duplicate, messageBox} = useItemRequests({
        path: 'filters', fields: FIELDS, getMapper,
        onAdded: addFilter, onEdited: editFilter, onRemoved: removeFilter
    });

    const details = [
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Class', field: 'classId', type: 'select', emptyValue: 'none', options: toOptions(classes), page: 'classes',
            help: 'The class whose properties can be chosen in the rules.'}
    ];
    const uses = (user, {id}) => user.filterId === id;
    const usedBy = [
        {type: 'View', page: 'views', data: views, uses},
        {type: 'Task', page: 'tasks', data: tasks, uses}
    ];
    const classOf = item => getClassById(classes, item.classId);
    const loaded = [classes, tags, users, enums].every(list => list != null);

    return (
        <>
            <MasterDetail
                title="Filters"
                help="A filter is a saved set of rules that choose data rows. It is used in views and tasks."
                itemName="filter"
                tableKey={getProjectTableKey('settings-filters')}
                data={filters}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="rules"
                notUsed={notUsedBy(usedBy, 'Not used in any view or task')}
                split={['details', 'rules']}
                tabs={[
                    detailsTab(details),
                    {
                        key: 'rules', label: 'Rules',
                        count: item => getObjectLengthStr(item.configuration.logic),
                        render: props => loaded &&
                            <FilterRules {...props} dataClass={classOf(props.item)} tags={tags} users={users} enums={enums}/>
                    },
                    usedInTab(usedBy),
                    {
                        key: 'properties', label: 'Properties',
                        count: item => propertiesCount(item.configuration.properties, classOf(item)),
                        render: ({item, editing, change}) =>
                            <OwnProperties properties={item.configuration.properties} dataClass={classOf(item)} editing={editing}
                                           used={usedProperties(item.configuration, item.configuration.properties ?? [])}
                                           onChange={properties => change({configuration: {...item.configuration, properties}})}/>
                    }
                ]}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicate}]}
                onRefresh={() => [fetchFilters, fetchClasses, fetchTags, fetchUsers, fetchEnums, fetchViews, fetchTasks].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
