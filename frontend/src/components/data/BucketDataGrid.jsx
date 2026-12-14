import React, {useCallback, useContext, useEffect, useMemo, useState} from 'react';
import {DataGrid, GridActionsCellItem, GridEditSingleSelectCell, useGridApiContext, useGridApiRef} from '@mui/x-data-grid';
import {Alert, Box, Button, Chip, IconButton, Snackbar, TextField, Tooltip, useTheme} from '@mui/material';
import {alpha} from '@mui/material/styles';
import Refresh from '@mui/icons-material/Refresh';
import Lock from '@mui/icons-material/Lock';
import LockOpen from '@mui/icons-material/LockOpen';
import TableRows from '@mui/icons-material/TableRows';
import AccessContext from '../../context/access/AccessContext';
import ViewMenuSelector from './ViewMenuSelector';
import MissingBucketTable from './MissingBucketTable';
import MissingActiveView from './MissingActiveView';
import prepareTableColumns, {getActiveView, getBucketTags, getBucketViews, getFetchColumns} from './BucketDataTableHelper';
import {getBucketTableState, getLastActiveView, getUsername, setLastActiveView} from '../../utils/ConfigurationStorage';
import {getPatchOptions, getPostOptions} from '../../utils/MaterialTableHelper';
import {getDataByIdUrl, getDataUrl} from '../../utils/UrlBuilder';
import {handleErrors} from '../../utils/FetchHelper';
import {FEATURE_MODIFYING, FEATURE_RESERVATION, FEATURE_SEARCH, isFeatureEnabled} from '../utils/ViewFeatures';

// PROTOTYPE: the bucket data in MUI X DataGrid (MIT) with editing in the cell. A cell can be edited without the edit
// button in a row reserved by the signed-in user (the reservation is the lock), when the view allows modifying.

// fetched besides the view's columns: the row's id and reservation, also when the view doesn't show them
const ID = '__id';
const RESERVED = '__reserved';
const OWNER = '__owner';
const EXTRA_COLUMNS = [{field: 'id', title: ID}, {field: 'reserved', title: RESERVED}, {field: 'owner', title: OWNER}];

// fields the server sets itself
const READ_ONLY_SOURCES = ['id', 'owner', 'reserved', 'createdAt', 'createdBy', 'modifiedAt', 'modifiedBy'];

// the free version of the grid shows at most 100 rows on a page
const PAGE_SIZES = [25, 50, 100];

const isMine = row => row[RESERVED] === true && row[OWNER] === getUsername();

// a choice from the list is saved at once (the grid would wait for Enter or a click elsewhere)
const SelectEditCell = props => {
    const apiRef = useGridApiContext();
    // after the grid has set the chosen value (handleChange of the cell sets it after this callback)
    const onValueChange = () => setTimeout(() => apiRef.current.stopCellEditMode({id: props.id, field: props.field}));
    return <GridEditSingleSelectCell {...props} onValueChange={onValueChange}/>;
}

const lookupOptions = lookup => Object.entries(lookup).map(([value, label]) => ({
    value: isNaN(Number(value)) ? value : Number(value),
    label
}));

// a column of the view (as prepared for the classic table) as a column of the grid
const toGridColumn = column => {
    const base = {
        field: column.field,
        headerName: column.title,
        source: column.source,
        // the columns definition says it as material-table does: always, onUpdate, onAdd or never
        editable: (column.editable === 'always' || column.editable === 'onUpdate') && !READ_ONLY_SOURCES.includes(column.source),
        sortable: true,
        filterable: false,
        minWidth: column.field === 'Id' ? 70 : 110,
        flex: column.field === 'Id' ? 0 : 1
    };
    if (column.lookup != null && column.source !== 'owner' && column.source !== 'createdBy' && column.source !== 'modifiedBy')
        return {
            ...base,
            type: 'singleSelect',
            valueOptions: lookupOptions(column.lookup),
            renderEditCell: params => <SelectEditCell {...params}/>
        };
    switch (column.type) {
        case 'numeric':
            return {...base, type: 'number', align: 'left', headerAlign: 'left'};
        case 'boolean':
            return {...base, type: 'boolean'};
        case 'datetime':
            return {...base, type: 'dateTime', valueGetter: value => value != null ? new Date(value) : null};
        case 'date':
            return {...base, type: 'date', valueGetter: value => value != null ? new Date(value) : null};
        default:
            return {...base, type: 'string'};
    }
}

// the value as the API takes it
const toApiValue = (column, value) => {
    if (value == null || value === '')
        return null;
    if (column.type === 'dateTime' || column.type === 'date')
        return value instanceof Date ? value.toISOString() : value;
    return value;
}

const sameValue = (before, after) => before instanceof Date || after instanceof Date
    ? (before?.getTime?.() ?? null) === (after?.getTime?.() ?? null)
    : before === after;

// the editable columns whose value differs
const changedColumns = (columns, newRow, oldRow) =>
    columns.filter(column => column.editable && !sameValue(oldRow[column.field], newRow[column.field]));

// the PATCH of the changed cells of a row
const toPatch = (columns, newRow, oldRow) => {
    const payload = {};
    const propertiesToSet = {};
    changedColumns(columns, newRow, oldRow).forEach(column => {
        const value = toApiValue(column, newRow[column.field]);
        if (column.source.startsWith('$'))
            propertiesToSet[column.source] = value;
        else
            payload[column.source] = value;
    });
    if (Object.keys(propertiesToSet).length > 0)
        payload.propertiesToSet = propertiesToSet;
    return payload;
}

const searchLogic = text => ({like: [{var: 'properties'}, `%${text}%`]});

export default function BucketDataGrid({onSwitchToTable}) {
    const theme = useTheme();
    const apiRef = useGridApiRef();
    const {buckets, activeBucket, views, columns, filters, tags, enums, users} = useContext(AccessContext);

    const [activeView, setActiveView] = useState(null);
    const [rows, setRows] = useState([]);
    const [rowCount, setRowCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [paginationModel, setPaginationModel] = useState({page: 0, pageSize: 25});
    const [sortModel, setSortModel] = useState([]);
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    // {severity, message, undo}
    const [toast, setToast] = useState(null);

    const bucketViews = useMemo(() => getBucketViews(activeBucket, views), [activeBucket, views]);
    const bucketTags = useMemo(() => activeBucket != null && tags != null ? getBucketTags(activeBucket, tags) : [],
        [activeBucket, tags]);

    useEffect(() => {
        if (activeBucket == null || bucketViews.length === 0) {
            setActiveView(null);
            return;
        }
        setActiveView(getActiveView(bucketViews, getLastActiveView(activeBucket.id)));
        setPaginationModel(model => ({...model, page: 0}));
        setSortModel([]);
    }, [activeBucket, bucketViews]);

    const tableColumns = useMemo(() => {
        if (activeView == null || columns == null || enums == null)
            return [];
        const columnsDef = columns.find(c => c.id === activeView.columnsId);
        return prepareTableColumns(columnsDef, bucketTags, enums, users, null, null, null);
    }, [activeView, columns, bucketTags, enums, users]);

    const modifying = isFeatureEnabled(FEATURE_MODIFYING, activeView);
    const reservation = isFeatureEnabled(FEATURE_RESERVATION, activeView);

    // the view's filter, or the rich filter saved for the bucket
    const activeLogic = useMemo(() => {
        if (activeView == null || activeBucket == null)
            return null;
        const saved = getBucketTableState(activeBucket.id);
        if (saved.logic !== undefined && saved.viewId === activeView.id)
            return saved.logic;
        const filter = (filters || []).find(f => f.id === activeView.filterId);
        return filter != null ? filter.configuration.logic : null;
    }, [activeView, activeBucket, filters]);

    const reload = () => setReloadKey(key => key + 1);

    const showError = error => setToast({severity: 'error', message: `${error}`});

    const patchRow = (id, payload) => fetch(getDataByIdUrl(activeBucket, id), getPatchOptions(payload)).then(handleErrors);

    const reserve = (row, reserved) => patchRow(row[ID], {reserved})
        .then(() => {
            setToast({severity: 'success', message: reserved ? `Row ${row[ID]} reserved — you can edit its cells now` : `Row ${row[ID]} released`});
            reload();
        })
        .catch(showError);

    const actionsColumn = {
        field: '__actions',
        type: 'actions',
        headerName: '',
        width: 50,
        getActions: ({row}) => {
            if (!reservation)
                return [];
            if (isMine(row))
                return [<GridActionsCellItem key="release" icon={<LockOpen fontSize="small"/>} title="Release"
                                            label="Release" onClick={() => reserve(row, false)}/>];
            if (row[RESERVED] !== true)
                return [<GridActionsCellItem key="reserve" icon={<Lock fontSize="small" color="disabled"/>} title="Reserve to edit"
                                            label="Reserve" onClick={() => reserve(row, true)}/>];
            return [<Tooltip key="other" title={`Reserved by ${row[OWNER]}`}><Lock fontSize="small" color="warning"/></Tooltip>];
        }
    };

    const gridColumns = useMemo(() => tableColumns.map(toGridColumn), [tableColumns]);
    const visibility = useMemo(() => Object.fromEntries(tableColumns.map(c => [c.field, c.hidden !== true])), [tableColumns]);

    // loads the page
    useEffect(() => {
        if (activeBucket == null || activeView == null || tableColumns.length === 0)
            return;
        let cancelled = false;
        const parts = [];
        if (appliedSearch.length > 0)
            parts.push(searchLogic(appliedSearch));
        if (activeLogic != null && Object.keys(activeLogic).length > 0)
            parts.push(activeLogic);
        const payload = {
            columns: [...getFetchColumns(tableColumns), ...EXTRA_COLUMNS],
            logic: parts.length > 0 ? {and: parts} : null
        };
        let url = `${getDataUrl(activeBucket)}/get?limit=${paginationModel.pageSize}&page=${paginationModel.page + 1}&count=true`;
        const sorted = sortModel[0];
        const sortColumn = sorted != null ? gridColumns.find(c => c.field === sorted.field) : null;
        if (sortColumn != null)
            url += sorted.sort === 'desc' ? `&sort=desc(${sortColumn.source})` : `&sort=${sortColumn.source}`;

        setLoading(true);
        fetch(url, getPostOptions(payload))
            .then(handleErrors)
            .then(result => {
                if (cancelled)
                    return;
                setRows(result.customData || []);
                setRowCount(result.total ?? 0);
            })
            .catch(error => !cancelled && showError(error))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
    }, [activeBucket, activeView, tableColumns, gridColumns, activeLogic, paginationModel, sortModel, appliedSearch, reloadKey]);

    // search after a pause in typing
    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== appliedSearch) {
                setAppliedSearch(search);
                setPaginationModel(model => ({...model, page: 0}));
            }
        }, 600);
        return () => clearTimeout(timer);
    }, [search]);

    const isCellEditable = useCallback(params => modifying && params.colDef.editable && isMine(params.row),
        [modifying]);

    // one PATCH per committed cell; an error puts the old value back
    const processRowUpdate = (newRow, oldRow) => {
        const payload = toPatch(gridColumns, newRow, oldRow);
        if (Object.keys(payload).length === 0)
            return oldRow;
        return patchRow(newRow[ID], payload).then(() => {
            const changed = changedColumns(gridColumns, newRow, oldRow);
            setToast({
                severity: 'success',
                message: `Saved: ${changed.map(c => c.headerName).join(', ') || 'row'} (row ${newRow[ID]})`,
                undo: () => patchRow(oldRow[ID], toPatch(gridColumns, oldRow, newRow))
                    .then(() => {
                        apiRef.current.updateRows([oldRow]);
                        setToast({severity: 'info', message: 'Change undone'});
                    })
                    .catch(showError)
            });
            return newRow;
        });
    };

    if (activeBucket == null && buckets.length === 0)
        return <MissingBucketTable/>;
    if (activeBucket == null)
        return <div/>;
    if (activeView == null)
        return <MissingActiveView/>;

    return (
        <Box sx={{height: 'calc(100vh - 74px)', display: 'flex', flexDirection: 'column'}}>
            <Box sx={{display: 'flex', alignItems: 'center', gap: 1, pr: 1}}>
                <Box sx={{flexGrow: 0}}>
                    <ViewMenuSelector views={bucketViews} activeView={activeView} onChange={view => {
                        setLastActiveView(activeBucket.id, view.id);
                        setActiveView(view);
                        setPaginationModel(model => ({...model, page: 0}));
                        setSortModel([]);
                    }}/>
                </Box>
                <Chip size="small" color="secondary" variant="outlined" label="Prototype: edit cells in rows reserved by you"/>
                <Box sx={{flexGrow: 1}}/>
                {isFeatureEnabled(FEATURE_SEARCH, activeView) &&
                    <TextField size="small" variant="standard" placeholder="Search properties" value={search}
                               onChange={event => setSearch(event.target.value)} sx={{width: 300}}/>}
                <Tooltip title="Refresh">
                    <IconButton onClick={reload}><Refresh/></IconButton>
                </Tooltip>
                <Tooltip title="Back to the classic table">
                    <IconButton onClick={onSwitchToTable}><TableRows/></IconButton>
                </Tooltip>
            </Box>
            <DataGrid
                key={`${activeBucket.id}-${activeView.id}`}
                apiRef={apiRef}
                rows={rows}
                columns={[actionsColumn, ...gridColumns]}
                initialState={{columns: {columnVisibilityModel: visibility}}}
                getRowId={row => row[ID]}
                rowCount={rowCount}
                loading={loading}
                density="compact"
                paginationMode="server"
                sortingMode="server"
                paginationModel={paginationModel}
                onPaginationModelChange={setPaginationModel}
                pageSizeOptions={PAGE_SIZES}
                sortModel={sortModel}
                onSortModelChange={setSortModel}
                disableColumnFilter
                disableRowSelectionOnClick
                isCellEditable={isCellEditable}
                processRowUpdate={processRowUpdate}
                onProcessRowUpdateError={showError}
                getRowClassName={params => isMine(params.row) ? 'row-mine' : ''}
                getCellClassName={params => params.isEditable ? 'cell-editable' : ''}
                sx={{
                    flexGrow: 1,
                    border: 0,
                    '& .row-mine': {
                        backgroundColor: alpha(theme.palette.secondary.main, 0.06),
                        boxShadow: `inset 3px 0 0 ${theme.palette.secondary.main}`
                    },
                    '& .cell-editable': {cursor: 'text'},
                    '& .cell-editable:hover': {
                        outline: `1px dashed ${alpha(theme.palette.secondary.main, 0.7)}`,
                        outlineOffset: '-2px'
                    }
                }}
            />
            <Snackbar open={toast != null} autoHideDuration={toast?.undo != null ? 6000 : 3000}
                      onClose={(event, reason) => reason !== 'clickaway' && setToast(null)}
                      anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}>
                {toast != null ?
                    <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}
                           action={toast.undo != null ?
                               <Button color="inherit" size="small" onClick={() => {
                                   const undo = toast.undo;
                                   setToast(null);
                                   undo();
                               }}>Undo</Button> : undefined}>
                        {toast.message}
                    </Alert> : <span/>}
            </Snackbar>
        </Box>
    );
}
