import React, {useContext} from "react";
import {Box, MenuItem, Select} from "@mui/material";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import ViewsContext from "../../context/views/ViewsContext";
import UsersContext from "../../context/users/UsersContext";
import RolesContext from "../../context/roles/RolesContext";
import ClassesContext from "../../context/classes/ClassesContext";
import BucketsContext from "../../context/buckets/BucketsContext";
import ColumnsContext from "../../context/columns/ColumnsContext";
import FiltersContext from "../../context/filters/FiltersContext";
import TeamsContext from "../../context/teams/TeamsContext";
import {getViewsMapper} from "../../utils/NullValueMappers";
import {formatViewSort, getSortableColumns, parseViewSort} from "../../utils/ViewSort";
import {features} from "../utils/ViewFeatures";
import MasterDetail from "../utils/MasterDetail";
import {accessTab, BUCKET_COLUMNS, linkedTab, NAME_COLUMNS} from "../utils/LinkedItems";
import {inputSx, toOptions} from "../utils/DetailFields";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'columnsId', 'filterId', 'sort', 'featuresIds', 'bucketsIds', 'classesIds', 'usersIds', 'roleId', 'teamsIds'];
const EMPTY = {name: '', columnsId: null, filterId: null, sort: null, bucketsIds: [], classesIds: [], usersIds: [], teamsIds: [], ...getViewsMapper()};
const FEATURE_COLUMNS = [{title: 'Name', field: 'name'}];

const NoIcon = () => null;

// the default sort of a view: one of the sortable columns of its columns definition and a direction; none = by id
const ViewSortEditor = ({value, sortableColumns, onChange, readOnly}) => {
    const parsed = parseViewSort(value);
    const source = parsed?.source ?? '';
    const ord = parsed?.ord ?? 'asc';
    const known = sortableColumns.some(column => column.source === source);
    return (
        <Box sx={{display: 'flex', gap: 1}}>
            <Select size="small" variant="outlined" value={source} displayEmpty readOnly={readOnly} sx={{flex: 1, ...inputSx(readOnly)}}
                    IconComponent={readOnly ? NoIcon : undefined}
                    SelectDisplayProps={{'aria-label': 'Default sort'}}
                    onChange={event => onChange(formatViewSort(event.target.value, ord))}>
                <MenuItem value="">By id</MenuItem>
                {/* a column no longer in the columns definition stays visible until it is changed */}
                {source !== '' && !known && <MenuItem value={source}>{source}</MenuItem>}
                {sortableColumns.map(column => <MenuItem key={column.source} value={column.source}>{column.title}</MenuItem>)}
            </Select>
            <Select size="small" variant="outlined" value={ord} disabled={source === ''} readOnly={readOnly} sx={{width: 150, ...inputSx(readOnly)}}
                    IconComponent={readOnly ? NoIcon : undefined}
                    SelectDisplayProps={{'aria-label': 'Direction'}}
                    onChange={event => onChange(formatViewSort(source, event.target.value))}>
                <MenuItem value="asc">ascending</MenuItem>
                <MenuItem value="desc">descending</MenuItem>
            </Select>
        </Box>
    );
};

export default function ViewsTab() {

    const {users, fetchUsers} = useContext(UsersContext);
    const {roles, fetchRoles} = useContext(RolesContext);
    const {classes, fetchClasses} = useContext(ClassesContext);
    const {columns, fetchColumns} = useContext(ColumnsContext);
    const {buckets, fetchBuckets} = useContext(BucketsContext);
    const {filters, fetchFilters} = useContext(FiltersContext);
    const {teams, fetchTeams} = useContext(TeamsContext);
    const {views, fetchViews, addView, editView, removeView} = useContext(ViewsContext);
    useLoaded(roles, fetchRoles);
    useLoaded(users, fetchUsers);
    useLoaded(views, fetchViews);
    useLoaded(classes, fetchClasses);
    useLoaded(buckets, fetchBuckets);
    useLoaded(columns, fetchColumns);
    useLoaded(filters, fetchFilters);
    useLoaded(teams, fetchTeams);

    const {save, remove, duplicate, messageBox} = useItemRequests({
        path: 'views', fields: FIELDS, getMapper: getViewsMapper,
        onAdded: addView, onEdited: editView, onRemoved: removeView
    });

    // the columns definition chosen for a view
    const columnsOf = view => (columns ?? []).find(({id}) => id === view.columnsId);

    const details = [
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Columns', field: 'columnsId', type: 'select', required: true, options: toOptions(columns),
            help: 'The columns definition of the data table.'},
        {title: 'Filter', field: 'filterId', type: 'select', emptyValue: null, options: toOptions(filters),
            help: 'The filter of the data table.'},
        {title: 'Default sort', field: 'sort',
            edit: ({item, value, onChange, readOnly}) =>
                <ViewSortEditor value={value} readOnly={readOnly} sortableColumns={getSortableColumns(columnsOf(item))} onChange={onChange}/>}
    ];

    return (
        <>
            <MasterDetail
                title="Views"
                help="A view is how users see the data of a bucket: its columns, filter, default sort and what can be done with the rows. A bucket needs at least one view to show its data."
                itemName="view"
                tableKey={getProjectTableKey('settings-views')}
                data={views}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="availableIn"
                split={['details', 'featuresIds']}
                combine={[{key: 'availableIn', label: 'Available in', keys: ['classesIds', 'bucketsIds'], row: true}]}
                tabs={[
                    detailsTab(details),
                    linkedTab({field: 'featuresIds', label: 'Features', columns: FEATURE_COLUMNS, data: features,
                        hint: 'What users can do in the view.', emptyText: 'No features enabled.'}),
                    linkedTab({field: 'bucketsIds', label: 'Buckets', columns: BUCKET_COLUMNS, data: buckets,
                        hint: 'The view is shown in these buckets.', emptyText: 'No buckets chosen.'}),
                    linkedTab({field: 'classesIds', label: 'Classes', columns: NAME_COLUMNS, data: classes,
                        hint: 'The view is shown in every bucket of these classes.', emptyText: 'No classes chosen.'}),
                    accessTab({users, roles, teams})
                ]}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicate}]}
                onRefresh={() => [fetchViews, fetchColumns, fetchFilters, fetchBuckets, fetchClasses, fetchUsers, fetchTeams]
                    .forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
