import React, {useContext, useEffect, useState} from "react";
import {useNavigate} from "react-router-dom";
import {Box, ListItemIcon, ListItemText, Menu, MenuItem, Select} from "@mui/material";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import DataIcon from "../common/BucketsIcon";
import StyledIcon from "../utils/StyledIcon";
import {getProjectDataPath} from "../../route/AppRouter";
import {getProjectTableKey, setLastActiveView} from "../../utils/ConfigurationStorage";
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
import {notAvailable} from "../utils/Usage";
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

    const navigate = useNavigate();
    // Open data: the menu of the buckets of a view {position, view, buckets}
    const [dataMenu, setDataMenu] = useState(null);

    // the buckets that show a view: chosen or of a chosen class (as getBucketViews in the data)
    const bucketsOf = view => (buckets ?? [])
        .filter(bucket => view.bucketsIds?.includes(bucket.id) || view.classesIds?.includes(bucket.classId))
        .sort((a, b) => a.name.localeCompare(b.name));

    // the table of the bucket in the data, with the view active
    const openData = (view, bucket) => {
        setDataMenu(null);
        setLastActiveView(bucket.id, view.id);
        navigate(`${getProjectDataPath()}/bucket/${encodeURIComponent(bucket.name)}`);
    };

    // Open data clicked {view, place}: done once the buckets are loaded (before, the view would be in none)
    const [dataRequest, setDataRequest] = useState(null);
    const openDataOf = (view, place) => setDataRequest({view, place});

    // one bucket: its table at once; more or none: a menu at the button
    useEffect(() => {
        if (dataRequest == null || buckets == null)
            return;
        const {view, place} = dataRequest;
        setDataRequest(null);
        const shownIn = bucketsOf(view);
        if (shownIn.length === 1)
            openData(view, shownIn[0]);
        else
            setDataMenu({position: {top: place.bottom, left: place.left}, view, buckets: shownIn});
    }, [dataRequest, buckets]); // eslint-disable-line react-hooks/exhaustive-deps

    // the columns definition chosen for a view
    const columnsOf = view => (columns ?? []).find(({id}) => id === view.columnsId);

    const details = [
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Columns', field: 'columnsId', type: 'select', required: true, options: toOptions(columns), page: 'columns',
            help: 'The columns definition of the data table.'},
        {title: 'Filter', field: 'filterId', type: 'select', emptyValue: null, options: toOptions(filters), page: 'filters',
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
                notUsed={notAvailable(buckets, classes)}
                split={['details', 'featuresIds']}
                combine={[{key: 'availableIn', label: 'Available in', keys: ['classesIds', 'bucketsIds'], row: true}]}
                tabs={[
                    detailsTab(details),
                    linkedTab({field: 'featuresIds', label: 'Features', columns: FEATURE_COLUMNS, data: features,
                        hint: 'What users can do in the view.', emptyText: 'No features enabled.'}),
                    linkedTab({field: 'bucketsIds', label: 'Buckets', page: 'buckets', columns: BUCKET_COLUMNS, data: buckets,
                        hint: 'The view is shown in these buckets.', emptyText: 'No buckets chosen.'}),
                    linkedTab({field: 'classesIds', label: 'Classes', page: 'classes', columns: NAME_COLUMNS, data: classes,
                        hint: 'The view is shown in every bucket of these classes.', emptyText: 'No classes chosen.'}),
                    accessTab({users, roles, teams})
                ]}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicate},
                    {title: 'Open data', icon: DataIcon, onClick: openDataOf}]}
                onRefresh={() => [fetchViews, fetchColumns, fetchFilters, fetchBuckets, fetchClasses, fetchUsers, fetchTeams]
                    .forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
            <Menu anchorReference="anchorPosition" anchorPosition={dataMenu?.position}
                  open={dataMenu != null} onClose={() => setDataMenu(null)}>
                {dataMenu?.buckets.length === 0 &&
                    <MenuItem disabled>Not shown in any bucket: choose buckets or classes</MenuItem>}
                {dataMenu?.buckets.map(bucket =>
                    <MenuItem key={bucket.id} dense onClick={() => openData(dataMenu.view, bucket)}>
                        <ListItemIcon>
                            {bucket.icon != null && <StyledIcon iconName={bucket.icon.name} iconColor={bucket.icon.color} iconSvg={bucket.icon.svg}/>}
                        </ListItemIcon>
                        <ListItemText primary={bucket.name}/>
                    </MenuItem>)}
            </Menu>
        </>
    );
}
