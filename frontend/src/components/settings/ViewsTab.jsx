import MaterialTable from '@material-table/core';
import React, {useContext, useEffect, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import useTableState from "../../utils/TableState";
import {selectCellText} from "../../utils/TableCellSelect";
import {Refresh} from "@mui/icons-material";
import {MenuItem, Select, useTheme} from "@mui/material";
import {
    getDeleteOptions,
    getPageSizeOptions,
    getPostOptions,
    getPutOptions,
    getSettingsTableHeight,
    getTableHeaderBackgroundColor,
    getTableRowBackgroundColor
} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {
    arraysEquals,
    convertNullValuesInObject,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import {
    getColumnBuckets,
    getColumnClasses,
    getColumnColumns,
    getColumnDescription,
    getColumnFilter,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName,
    getColumnRole,
    getColumnTeams,
    getColumnUsers
} from "../utils/StandardColumns";
import {getViewsMapper} from "../../utils/NullValueMappers";
import ViewsContext from "../../context/views/ViewsContext";
import UsersContext from "../../context/users/UsersContext";
import RolesContext from "../../context/roles/RolesContext";
import ClassesContext from "../../context/classes/ClassesContext";
import BucketsContext from "../../context/buckets/BucketsContext";
import ColumnsContext from "../../context/columns/ColumnsContext";
import FiltersContext from "../../context/filters/FiltersContext";
import TeamsContext from "../../context/teams/TeamsContext";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SelectMultiViewFeaturesLookup
    from "../lookup/SelectMultiViewFeaturesLookup";
import CloneIcon from "@mui/icons-material/ViewStream";
import {describeViewSort, formatViewSort, getSortableColumns, parseViewSort} from "../../utils/ViewSort";
import TableContainer from "../utils/TableContainer";

// the default sort of a view: one of the sortable columns of its columns definition and a direction; none = by id
const ViewSortEditor = ({value, sortableColumns, onChange}) => {
    const parsed = parseViewSort(value);
    const source = parsed?.source ?? '';
    const ord = parsed?.ord ?? 'asc';
    const known = sortableColumns.some(c => c.source === source);
    return (
        <div style={{display: 'flex', gap: 8}}>
            <Select variant="standard" size="small" value={source} displayEmpty sx={{minWidth: 120}}
                    onChange={e => onChange(formatViewSort(e.target.value, ord))}>
                <MenuItem value=""><em>none (id)</em></MenuItem>
                {/* a column no longer in the columns definition stays visible until it is changed */}
                {source !== '' && !known && <MenuItem value={source}>{source}</MenuItem>}
                {sortableColumns.map(c => <MenuItem key={c.source} value={c.source}>{c.title}</MenuItem>)}
            </Select>
            <Select variant="standard" size="small" value={ord} disabled={source === ''}
                    onChange={e => onChange(formatViewSort(source, e.target.value))}>
                <MenuItem value="asc">ascending</MenuItem>
                <MenuItem value="desc">descending</MenuItem>
            </Select>
        </div>
    );
}

export default function ViewsTab() {

    const theme = useTheme();
    const tableRef = React.createRef();
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const tableState = useTableState(getProjectTableKey('settings-views'));
    const usersContext = useContext(UsersContext);
    const {users, fetchUsers, notifyUsers} = usersContext;
    const rolesContext = useContext(RolesContext);
    const {roles, fetchRoles} = rolesContext;
    const classesContext = useContext(ClassesContext);
    const {classes, fetchClasses} = classesContext;
    const columnsContext = useContext(ColumnsContext);
    const {columns, fetchColumns} = columnsContext;
    const bucketsContext = useContext(BucketsContext);
    const {buckets, fetchBuckets} = bucketsContext;
    const filtersContext = useContext(FiltersContext);
    const {filters, fetchFilters} = filtersContext;
    const teamsContext = useContext(TeamsContext);
    const {teams, fetchTeams} = teamsContext;
    const viewsContext = useContext(ViewsContext);
    const {views, fetchViews, addView, editView, removeView} = viewsContext;
    const changeableFields = ['name', 'description', 'classesIds', 'bucketsIds', 'usersIds', 'columnsId', 'filterId', 'featuresIds', 'grantAccess', 'roleId', 'teamsIds', 'sort'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']},
        columnsId: {title: 'Columns', check: ['notEmpty', 'selected']}
    };

    useEffect(() => {
        if (roles == null)
            fetchRoles();
    }, [roles, fetchRoles]);

    useEffect(() => {
        if (users == null)
            fetchUsers();
    }, [users, fetchUsers]);

    useEffect(() => {
        if (views == null)
            fetchViews();
    }, [views, fetchViews]);

    useEffect(() => {
        if (classes == null)
            fetchClasses();
    }, [classes, fetchClasses]);

    useEffect(() => {
        if (buckets == null)
            fetchBuckets();
    }, [buckets, fetchBuckets]);

    useEffect(() => {
        if (columns == null)
            fetchColumns();
    }, [columns, fetchColumns]);

    useEffect(() => {
        if (filters == null)
            fetchFilters();
    }, [filters, fetchFilters]);

    useEffect(() => {
        if (teams == null)
            fetchTeams();
    }, [teams, fetchTeams]);
    // the columns definition chosen for a view
    const getViewColumns = (rowData) => (columns ?? []).find(c => c.id === rowData.columnsId);

    const cloneItem = (rowData) => {
        fetch(getBaseUrl('views'), getPostOptions(rowData))
            .then(handleErrors)
            .catch(error => {
                setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
            })
            .then((views) => {
                if (views != null) {
                    addView(convertNullValuesInObject(views, getViewsMapper()));
                }
            });
    }

    return (
        <div onDoubleClick={selectCellText}>
            <MaterialTable
                title='Views'
                tableRef={tableRef}
                columns={tableState.columns([
                    getColumnName("20%"),
                    getColumnDescription("20%"),
                    getColumnColumns(columns),
                    getColumnFilter(filters),
                    {
                        title: 'Default sort', field: 'sort', filtering: false, sorting: false,
                        render: rowData => describeViewSort(rowData.sort, getViewColumns(rowData)),
                        editComponent: props => <ViewSortEditor
                            value={props.value}
                            sortableColumns={getSortableColumns(getViewColumns(props.rowData))}
                            onChange={props.onChange}/>
                    },
                    getColumnBuckets(buckets, 'Show in buckets'),
                    getColumnClasses(classes, 'Show by classes'),
                    getColumnUsers(users, roles, 'Access for user'),
                    getColumnRole(roles, 'Access via role'),
                    getColumnTeams(teams, 'Access via team'),
                    {
                        title: 'Enabled features', field: 'featuresIds', filtering: false, sorting: false,// initialEditValue: [],
                        render: rowData => rowData.featuresIds != null ? `[${rowData.featuresIds.length}]` : '[0]',
                        editComponent: props => <SelectMultiViewFeaturesLookup rowData={props.rowData}
                                                                               onChange={props.onChange}/>
                    },
                    getColumnModifiedBy(),
                    getColumnModifiedAt()
                ])}
                data={tableState.data(views != null ? views : [])}
                key={tableState.key}
                {...tableState.callbacks}
                options={{
                    ...tableState.options,
                    pageSizeOptions: getPageSizeOptions(),
                    paginationType: 'stepped',
                    actionsColumnIndex: -1,
                    maxColumnSort: 1,
                    search: true,
                    filtering: tableState.filtering,
                    debounceInterval: 700,
                    padding: 'dense',
                    headerStyle: {
                        position: 'sticky',
                        top: 0,
                        backgroundColor: getTableHeaderBackgroundColor(theme),
                        zIndex: 2
                    },
                    cellStyle: {whiteSpace: 'nowrap'},
                    maxBodyHeight: getSettingsTableHeight(),
                    minBodyHeight: getSettingsTableHeight(),
                    rowStyle: rowData => ({backgroundColor: getTableRowBackgroundColor(rowData, theme)})
                }}
                components={{
                    Container: TableContainer
                }}
                actions={[
                    {
                        icon: () => <Refresh/>,
                        tooltip: 'Refresh',
                        isFreeAction: true,
                        onClick: () => fetchViews()
                    },
                    {
                        icon: tableState.filterIcon,
                        tooltip: 'Enable/disable filter',
                        isFreeAction: true,
                        onClick: tableState.toggleFiltering
                    },
                    {
                        icon: () => <CloneIcon/>,
                        tooltip: 'Duplicate',
                        onClick: (event, rowData) => cloneItem(rowData)
                    }
                ]}
                editable={{
                    // the added row goes into the list, so not before it is loaded
                    onRowAdd: views == null ? undefined : newData =>
                        new Promise((resolve, reject) => {
                            let message = validateItem(newData, fieldsSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'warning',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            fetch(getBaseUrl('views'), getPostOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    reject();
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                })
                                .then((view) => {
                                    if (view != null) {
                                        addView(convertNullValuesInObject(view, getViewsMapper()));
                                        notifyUsers('VIEW', view.id, view['usersIds']);
                                        resolve();
                                    }
                                });
                        }),

                    onRowUpdate: (newData, oldData) =>
                        new Promise((resolve, reject) => {
                            if (!isItemChanged(oldData, newData, changeableFields)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'info',
                                    title: 'Nothing changed',
                                    message: ''
                                });
                                reject();
                                return;
                            }

                            let message = validateItem(newData, fieldsSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            fetch(getBaseUrl('views'), getPutOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((view) => {
                                    if (view != null) {
                                        editView(convertNullValuesInObject(view, getViewsMapper()));
                                        if (!arraysEquals(newData, oldData, 'usersIds'))
                                            notifyUsers('VIEW', view.id, view['usersIds']);
                                        resolve();
                                    }
                                });
                        }),

                    onRowDelete: oldData =>
                        new Promise((resolve, reject) => {
                            setTimeout(() => {
                                let e = false;
                                fetch(getBaseUrl(`views/${oldData.id}`), getDeleteOptions())
                                    .then(handleErrors)
                                    .catch(error => {
                                        e = true;
                                        if (error.includes('already used by items'))
                                            setMessageBox({
                                                open: true,
                                                severity: 'warning',
                                                title: 'Item can not be removed',
                                                message: error
                                            });
                                        else
                                            setMessageBox({
                                                open: true,
                                                severity: 'error',
                                                title: 'Error',
                                                message: error
                                            });
                                        reject();
                                    })
                                    .then(() => {
                                        if (!e) {
                                            removeView(oldData.id);
                                            notifyUsers('VIEW', oldData.id, []);
                                            resolve();
                                        }
                                    });

                            }, 100);
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </div>
    );
}
