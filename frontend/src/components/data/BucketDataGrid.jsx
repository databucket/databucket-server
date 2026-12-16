import React, {useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {DataGrid, GridEditSingleSelectCell, useGridApiContext, useGridApiRef} from '@mui/x-data-grid';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    Dialog,
    DialogActions,
    Divider,
    Menu,
    DialogContent,
    DialogContentText,
    DialogTitle,
    IconButton,
    InputAdornment,
    ListItemIcon,
    ListItemText,
    MenuItem,
    Select,
    Snackbar,
    TextField,
    Tooltip,
    useTheme
} from '@mui/material';
import {alpha, darken, lighten} from '@mui/material/styles';
import Refresh from '@mui/icons-material/Refresh';
import Lock from '@mui/icons-material/Lock';
import LockOpen from '@mui/icons-material/LockOpen';
import TableRows from '@mui/icons-material/TableRows';
import Save from '@mui/icons-material/Save';
import Undo from '@mui/icons-material/Undo';
import FilterList from '@mui/icons-material/FilterList';
import ContentCopy from '@mui/icons-material/ContentCopy';
import LocalOffer from '@mui/icons-material/LocalOffer';
import Delete from '@mui/icons-material/Delete';
import AddBox from '@mui/icons-material/AddBox';
import Close from '@mui/icons-material/Close';
import Remove from '@mui/icons-material/Remove';
import SearchIcon from '@mui/icons-material/Search';
import ImportExport from '@mui/icons-material/ImportExport';
import ViewColumn from '@mui/icons-material/ViewColumn';
import FilterAlt from '@mui/icons-material/FilterAlt';
import EditNote from '@mui/icons-material/EditNote';
import TaskExecutionDialog from '../dialogs/TaskExecutionDialog';
import {searchLogic} from '../../utils/SearchLogic';
import {selectCellText} from '../../utils/TableCellSelect';
import AvailableTagsDialog from '../dialogs/AvailableTagsDialog';
import RichFilterDialog from '../dialogs/RichFilterDialog';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import SettingsBackupRestore from '@mui/icons-material/SettingsBackupRestore';
import ImportDataDialog from '../dialogs/ImportDataDialog';
import GenerateDataDialog from '../dialogs/GenerateDataDialog';
import {exportCsv} from '../../utils/CsvExport';
import SelectedRowsDialog from './SelectedRowsDialog';
import RateReviewOutlined from '@mui/icons-material/RateReviewOutlined';
import History from '@mui/icons-material/History';
import DuplicateIcon from '@mui/icons-material/ViewStream';
import DataDetailsDialog from '../dialogs/DataDetailsDialog';
import DataHistoryDialog from '../dialogs/DataHistoryDialog';
import {copyToClipboard, toMarkdownTable} from '../../utils/MarkdownTable';
import AccessContext from '../../context/access/AccessContext';
import ViewMenuSelector from './ViewMenuSelector';
import TableDynamicIcon from '../utils/TableDynamicIcon';
import {ActionButton, useCheckColor} from '../utils/SettingsGrid';
import {FilterHeader, filterLogic, hasFilter} from './GridColumnFilter';
import MissingBucketTable from './MissingBucketTable';
import MissingActiveView from './MissingActiveView';
import prepareTableColumns, {getActiveView, getBucketTags, getBucketViews, getFetchColumns} from './BucketDataTableHelper';
import {
    clearBucketColumns,
    clearBucketTableState,
    getBucketColumns,
    getBucketPageSize,
    getBucketTableState,
    getLastActiveView,
    getUsername,
    setBucketColumns,
    setBucketPageSize,
    setBucketTableState,
    setLastActiveView
} from '../../utils/ConfigurationStorage';
import {getStartOrder} from '../../utils/ViewSort';
import {
    getDeleteOptions,
    getGetOptions,
    getPatchOptions,
    getPageSizeOptions,
    getPostOptions,
    getTableHeaderBackgroundColor,
    getTableToolbarBackgroundColor, TABLE_ICONS, TOOLBAR_ICONS
} from '../../utils/MaterialTableHelper';
import {getDataByIdUrl, getDataHistoryUrl, getDataUrl} from '../../utils/UrlBuilder';
import {handleErrors} from '../../utils/FetchHelper';
import {setUnsavedChangesGuard, whenLeaving} from '../../utils/UnsavedChanges';
import {
    FEATURE_AVAILABLE_TAGS,
    FEATURE_CREATION,
    FEATURE_EXPORT,
    FEATURE_GENERATE,
    FEATURE_IMPORT,
    FEATURE_DETAILS,
    FEATURE_DUPLICATE,
    FEATURE_FILTER,
    FEATURE_HISTORY,
    FEATURE_MODIFYING,
    FEATURE_REMOVAL,
    FEATURE_RICH_FILTER,
    FEATURE_RESERVATION,
    FEATURE_SEARCH,
    FEATURE_SELECTION,
    FEATURE_TASKS,
    isFeatureEnabled
} from '../utils/ViewFeatures';

// The bucket data in MUI X DataGrid (MIT) with editing in the cell. A cell can be edited without the edit
// button in a free row or one reserved by the signed-in user, when the view allows modifying; a row reserved by someone
// else is in use and stays locked (the server checks it again on Save: skipReservedByOthers) unless the user unlocks it
// knowingly (Edit anyway: lock icon, double click or Enter in its cell) - then it is saved as it is, still reserved. The edits stay in the browser until Save (or Ctrl+S); leaving them (another bucket, view, page…) asks first.

// fetched besides the view's columns: the row's id and reservation, also when the view doesn't show them
const ID = '__id';
const RESERVED = '__reserved';
// "no" as in the other tables (a dash, not the X of the grid)
const GRID_ICONS = {booleanCellFalseIcon: Remove};
const OWNER = '__owner';
const EXTRA_COLUMNS = [{field: 'id', title: ID}, {field: 'reserved', title: RESERVED}, {field: 'owner', title: OWNER}];

// fields the server sets itself
const READ_ONLY_SOURCES = ['id', 'owner', 'reserved', 'createdAt', 'createdBy', 'modifiedAt', 'modifiedBy'];

// the sizes of the classic table; the free version of the grid shows at most 100 rows on a page
const PAGE_SIZES = [...getPageSizeOptions(), 100];

// the most rows of "Export CSV - all matching rows" (as in the classic table)
const EXPORT_LIMIT = 10000;

// DataGrid v8 keeps the selection as {type, ids}
const NO_SELECTION = {type: 'include', ids: new Set()};

const isMine = row => row[RESERVED] === true && row[OWNER] === getUsername();
// a row reserved by someone else is in use (e.g. by a test) and can't be edited unless unlocked; free and own rows can
const isEditableRow = row => row[RESERVED] !== true || isMine(row);
const isReservedByOther = row => row[RESERVED] === true && !isMine(row);

// a new row (Add) not saved yet: a negative id of the browser until the server gives it one
const NEW = '__new';
const isNew = row => row[NEW] === true;
let lastNewId = 0;
const newRow = () => ({[ID]: --lastNewId, [NEW]: true, [RESERVED]: false, [OWNER]: null});

// a day of a date property: local midnight of that day for the grid, whatever the time zone is. Stored as a day or as its
// midnight in UTC; another time is a moment, shown as the local day
const parseDay = value => {
    const day = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})(T00:00(:00(\.0+)?)?Z)?$/) : null;
    return day != null ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(value);
};
const formatDay = date => [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');

const isEmptyValue = value => value == null || value === '';

// the POST of a new row: its filled cells (the columns editable on add), properties by their paths
const toNewData = (columns, row) => {
    const payload = {properties: {}};
    columns.filter(column => column.editOnAdd && !isEmptyValue(row[column.field])).forEach(column => {
        const value = toApiValue(column, row[column.field]);
        if (column.source.startsWith('$.')) {
            const path = column.source.substring(2).split('.');
            let node = payload.properties;
            path.slice(0, -1).forEach(key => node = (node[key] = node[key] ?? {}));
            node[path[path.length - 1]] = value;
        } else
            payload[column.source] = value;
    });
    return payload;
};

// a choice from the list is saved at once (the grid would wait for Enter or a click elsewhere)
const SelectEditCell = props => {
    const apiRef = useGridApiContext();
    // after the grid has set the chosen value (handleChange of the cell sets it after this callback)
    const onValueChange = () => setTimeout(() => apiRef.current.stopCellEditMode({id: props.id, field: props.field}));
    return <GridEditSingleSelectCell {...props} onValueChange={onValueChange}/>;
}

// tag ids are numbers; enum values stay as they are stored (also "1")
const lookupOptions = (lookup, numeric) => Object.entries(lookup).map(([value, label]) => ({
    value: numeric ? Number(value) : value,
    label
}));

const enumIcon = (items, value) => items.find(item => item.value === value)?.icon;

// an enum with icons shows the icon of the value, as the classic table; its name in the tooltip
const IconCell = ({items, value}) => {
    const item = items.find(i => i.value === value);
    return item != null
        ? <Tooltip title={item.text}><span style={{display: 'flex', alignItems: 'center', height: '100%'}}><TableDynamicIcon icon={item.icon}/></span></Tooltip>
        : <span/>;
};

// the editor of an enum with icons: the list with the icons and names, open at once; a choice is kept at once
const IconSelectEditCell = ({id, field, value, items}) => {
    const apiRef = useGridApiContext();
    const chosen = useRef(false);
    const choose = async newValue => {
        chosen.current = true;
        await apiRef.current.setEditCellValue({id, field, value: newValue});
        apiRef.current.stopCellEditMode({id, field});
    };
    return (
        <Select open autoFocus fullWidth variant="standard" disableUnderline value={value ?? ''}
                onChange={() => undefined}
                // closed without a choice (Escape, a click elsewhere): the value stays
                onClose={() => setTimeout(() => !chosen.current
                    && apiRef.current.stopCellEditMode({id, field, ignoreModifications: true}))}
                renderValue={selected => <TableDynamicIcon icon={enumIcon(items, selected)}/>}
                sx={{px: 1}}>
            {items.map(item =>
                <MenuItem key={item.value} value={item.value} onClick={() => choose(item.value)}>
                    <ListItemIcon><TableDynamicIcon icon={item.icon}/></ListItemIcon>
                    <ListItemText primary={item.text}/>
                </MenuItem>)}
        </Select>
    );
};

// the user can narrow a column to this; by default it isn't narrower than MIN_WIDTH
const NARROWEST = 50;
const MIN_WIDTH = 80;
const MAX_CONTENT_WIDTH = 400;

// the width set in the columns definition, in pixels; null = none ("1px" / "1%", see prepareTableColumns)
const definedWidth = column => {
    const width = Number(/^(\d+(\.\d+)?)px$/.exec(column.width ?? '')?.[1]);
    return width > 1 ? width : null;
};

// the text of a cell as the grid shows it; null = an icon
const shownText = (column, row) => {
    const value = column.valueGetter != null ? column.valueGetter(row[column.field]) : row[column.field];
    if (isEmptyValue(value))
        return '';
    if (column.type === 'boolean' || (column.type === 'singleSelect' && column.renderCell != null))
        return null;
    if (column.type === 'singleSelect')
        return column.valueOptions.find(option => option.value === value)?.label ?? `${value}`;
    if (column.type === 'dateTime')
        return value.toLocaleString();
    if (column.type === 'date')
        return value.toLocaleDateString();
    return typeof value === 'object' ? JSON.stringify(value) : `${value}`;
};

const canvas = document.createElement('canvas').getContext('2d');

// the width that shows the title and the values of the rows in full, up to MAX_CONTENT_WIDTH (longer ones end with …)
// unless the columns definition says that the column always shows its full values
const contentWidth = (column, rows, theme) => {
    const {fontFamily, body2, htmlFontSize} = theme.typography;
    const size = parseFloat(body2.fontSize) * (`${body2.fontSize}`.endsWith('rem') ? htmlFontSize : 1);
    const widthOf = (text, weight) => {
        canvas.font = `${weight} ${size}px ${fontFamily}`;
        return canvas.measureText(text).width;
    };
    // the paddings and the sort arrow
    const title = widthOf(column.headerName, 500) + 50;
    // 500: a changed cell is bolder
    const values = Math.max(0, ...rows.map(row => widthOf(shownText(column, row) ?? '', 500) + 24));
    return Math.ceil(Math.min(column.fullValue ? Infinity : MAX_CONTENT_WIDTH, Math.max(title, values)));
};

// a column of the view (as prepared for the classic table) as a column of the grid
const toGridColumn = column => {
    const base = {
        field: column.field,
        headerName: column.title,
        source: column.source,
        // the columns definition says it as material-table does: always, onUpdate, onAdd or never
        editOnUpdate: (column.editable === 'always' || column.editable === 'onUpdate') && !READ_ONLY_SOURCES.includes(column.source),
        editOnAdd: (column.editable === 'always' || column.editable === 'onAdd') && !READ_ONLY_SOURCES.includes(column.source),
        sortable: true,
        filterable: false,
        minWidth: NARROWEST,
        definedWidth: definedWidth(column),
        fullValue: column.fullValue === true
    };
    // the grid edits a cell only of an editable column; which rows: isCellEditable
    base.editable = base.editOnUpdate || base.editOnAdd;
    if (column.lookup != null && column.source !== 'owner' && column.source !== 'createdBy' && column.source !== 'modifiedBy')
        return {
            ...base,
            type: 'singleSelect',
            valueOptions: lookupOptions(column.lookup, column.source === 'tagId'),
            // the keys of an enum are texts; a property may hold the same value as a number or true / false
            ...(column.source !== 'tagId' ? {valueGetter: value => value != null ? String(value) : value} : {}),
            ...(column.enumItems != null ? {
                renderCell: params => <IconCell items={column.enumItems} value={params.value}/>,
                renderEditCell: params => <IconSelectEditCell {...params} items={column.enumItems}/>
            } : {
                renderEditCell: params => <SelectEditCell {...params}/>
            })
        };
    switch (column.type) {
        case 'numeric':
            // the number as it is stored: the grid would group its digits and round it to 3 decimal places
            return {...base, type: 'number', align: 'left', headerAlign: 'left', valueFormatter: value => value ?? ''};
        case 'boolean':
            return {...base, type: 'boolean'};
        case 'datetime':
            return {...base, type: 'dateTime', valueGetter: value => isEmptyValue(value) ? null : new Date(value)};
        case 'date':
            return {...base, type: 'date', valueGetter: value => isEmptyValue(value) ? null : parseDay(value)};
        default:
            return {...base, type: 'string'};
    }
}

// the value as the API takes it; before: the loaded value, whose format is kept (a day with or without the time, an enum
// value stored as a number or true / false)
const toApiValue = (column, value, before) => {
    if (value == null || value === '')
        return null;
    if (column.type === 'date' && value instanceof Date)
        return formatDay(value) + (typeof before === 'string' && before.includes('T') ? 'T00:00:00.000Z' : '');
    if (column.type === 'dateTime')
        return value instanceof Date ? value.toISOString() : value;
    if (column.type === 'singleSelect' && typeof value === 'string') {
        if (typeof before === 'number' && value.trim() !== '' && !isNaN(value))
            return Number(value);
        if (typeof before === 'boolean' && (value === 'true' || value === 'false'))
            return value === 'true';
    }
    return value;
}

// the grid gives back its own form of a value (a Date, the text of an enum value): an untouched cell isn't a change
const sameValue = (column, before, after) => {
    if (before === after)
        return true;
    if (isEmptyValue(before) || isEmptyValue(after))
        return (before ?? null) === (after ?? null);
    if (column.type === 'dateTime' || column.type === 'date') {
        const time = value => (column.type === 'date' ? parseDay(value) : new Date(value)).getTime();
        return time(before) === time(after);
    }
    return column.type === 'singleSelect' && String(before) === String(after);
};

// the editable columns whose value differs
const changedColumns = (columns, newRow, oldRow) =>
    columns.filter(column => column.editable && !sameValue(column, oldRow[column.field], newRow[column.field]));

// the PATCH of the changed cells of a row
const toPatch = (columns, newRow, oldRow) => {
    const payload = {};
    const propertiesToSet = {};
    changedColumns(columns, newRow, oldRow).forEach(column => {
        const value = toApiValue(column, newRow[column.field], oldRow[column.field]);
        if (column.source.startsWith('$'))
            propertiesToSet[column.source] = value;
        else
            payload[column.source] = value;
    });
    if (Object.keys(propertiesToSet).length > 0)
        payload.propertiesToSet = propertiesToSet;
    return payload;
}

// a row of the classic table: the background a bit darker (light theme) or lighter (dark theme)
const rowColor = (theme, amount) => theme.palette.mode === 'light'
    ? darken(theme.palette.background.default, amount)
    : lighten(theme.palette.background.default, amount);


export default function BucketDataGrid({onSwitchToTable}) {
    const theme = useTheme();
    const checkboxColor = useCheckColor();
    const clickedTint = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.28 : 0.2);
    const apiRef = useGridApiRef();
    const {buckets, activeBucket, views, columns, filters, tags, enums, users} = useContext(AccessContext);

    const [activeView, setActiveView] = useState(null);
    // the bucket the state below belongs to: just after a change of the bucket it is still the previous one
    const [startedBucketId, setStartedBucketId] = useState(null);
    const startedView = useRef(null);
    const [rows, setRows] = useState([]);
    const [rowCount, setRowCount] = useState(0);
    const [loading, setLoading] = useState(false);
    const [paginationModel, setPaginationModel] = useState({page: 0, pageSize: 25});
    const [sortModel, setSortModel] = useState([]);
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    // the API doesn't count the matching rows by default (slow for many): the first page of the rules asks for the
    // total, the next pages use it (as in the classic table); any reload counts again
    const knownTotal = useRef(null);
    // {severity, message}
    // the message at the bottom; its number makes each one a new Snackbar: the next message would take over the time
    // left of the one before and could be gone at once
    const [toast, setShownToast] = useState(null);
    const toastNumber = useRef(0);
    const setToast = useCallback(message => {
        if (message != null)
            toastNumber.current += 1;
        setShownToast(message);
    }, []);
    // the edited rows not saved yet: id -> {original: the row as loaded, row: as edited}
    const [pending, setPending] = useState({});
    // rows reserved by someone else the user chose to edit anyway: {id: true}, until saved, discarded or loaded again
    const [unlocked, setUnlocked] = useState({});
    const unlockedRef = useRef(unlocked);
    unlockedRef.current = unlocked;
    // the question "Edit anyway?": {id, owner, then}
    const [unlockRequest, setUnlockRequest] = useState(null);
    const pendingRef = useRef(pending);
    pendingRef.current = pending;
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    // an action waiting for the answer to "save the changes?": {proceed, cancel}
    const [leaveRequest, setLeaveRequest] = useState(null);
    // the filter row (Enable/disable filter) and the column filters {field: value}, as the classic table keeps them
    const [filtering, setFiltering] = useState(false);
    const [filterValues, setFilterValues] = useState({});
    // the values now: two filters may apply before the next render, the second one must not drop the first
    const filterValuesRef = useRef(filterValues);
    const applyFilterValues = values => {
        filterValuesRef.current = values;
        setFilterValues(values);
    };
    // a new version puts the applied values back into the filter inputs (after Cancel in the unsaved changes dialog)
    const [filterInputs, setFilterInputs] = useState(0);
    // the selected rows of the page (the checkboxes, as in the classic table) and the dialog of an action on them
    const [selection, setSelection] = useState(NO_SELECTION);
    const [selectionDialog, setSelectionDialog] = useState(null);
    // the menu of the right mouse button: {open, left, top, row, column, ofSelection}; it keeps its row while closing
    const [rowMenu, setRowMenu] = useState({open: false});
    const textSelected = useRef(false);
    // the clicked row: its actions are next to the view selector, as in Settings
    const [clickedRowId, setClickedRowId] = useState(null);
    // the Import / Export / Generate menu and its dialogs
    const [importExportAnchor, setImportExportAnchor] = useState(null);
    const [importOpen, setImportOpen] = useState(false);
    const [generateOpen, setGenerateOpen] = useState(false);
    // the columns as the user arranged them, shared with the classic table (per bucket and view):
    // {order: [field], hidden: {field: true/false}, widths: {field: pixels, set by dragging}}, null = as the view defines them
    const [layout, setLayout] = useState(null);
    const [columnsAnchor, setColumnsAnchor] = useState(null);
    // the Rich filter dialog; a new version reads the filter saved for the bucket again
    const [richFilterOpen, setRichFilterOpen] = useState(false);
    // the Task execution dialog (tasks and reservation share it, as in the classic table)
    const [tasksOpen, setTasksOpen] = useState(false);
    const [logicVersion, setLogicVersion] = useState(0);
    // the row of the Data details dialog (as the API gives it) and the history of the Data history dialog
    // (the dialogs keep their row when closed: they still render it while closing, as in the classic table)
    const [details, setDetails] = useState({open: false, dataRow: null});
    const [history, setHistory] = useState({open: false, dataRowId: 0, history: []});

    const bucketViews = useMemo(() => getBucketViews(activeBucket, views), [activeBucket, views]);
    const bucketTags = useMemo(() => activeBucket != null && tags != null ? getBucketTags(activeBucket, tags) : [],
        [activeBucket, tags]);

    // the sort a view starts with, as in the classic table: the user's own sort saved for the bucket and view (also no
    // sort), otherwise the view's default sort (getStartOrder: colId = index among the enabled columns)
    const viewSavedState = view => {
        const savedState = getBucketTableState(activeBucket.id);
        if (savedState.viewId === view.id)
            return savedState;
        // the saved state belongs to one view; another view starts clean (as in the classic table)
        clearBucketTableState(activeBucket.id);
        setBucketTableState(activeBucket.id, {viewId: view.id});
        return {viewId: view.id};
    };

    const viewSortModel = (view, savedState) => {
        const columnsDef = (columns || []).find(c => c.id === view.columnsId);
        const order = getStartOrder(savedState, view, columnsDef);
        if (order == null || enums == null)
            return [];
        const column = prepareTableColumns(columnsDef, bucketTags, enums, users, null, null, null)[order.colId];
        return column != null ? [{field: column.field, sort: order.ord}] : [];
    };

    // the user's sort, kept as the classic table keeps it: {colId, ord}, null = no sort
    const saveSort = model => {
        const sorted = model[0];
        const colId = sorted != null ? tableColumns.findIndex(column => column.field === sorted.field) : -1;
        setBucketTableState(activeBucket.id, {order: colId >= 0 ? {colId, ord: sorted.sort} : null});
    };

    // a view starts on its first page with its sort and filters
    const startView = view => {
        const savedState = viewSavedState(view);
        setActiveView(view);
        setStartedBucketId(activeBucket.id);
        // another bucket or view: its rows aren't loaded yet, and the old ones must not be shown (nor changed) as its own
        const key = `${activeBucket.id}-${view.id}`;
        if (startedView.current !== key) {
            startedView.current = key;
            setRows([]);
            setRowCount(0);
            setSelection(NO_SELECTION);
            setClickedRowId(null);
        }
        // the page and the page size the bucket was left with (a new view starts on its first page)
        setPaginationModel({page: savedState.page ?? 0, pageSize: getBucketPageSize(activeBucket.id)});
        setSortModel(viewSortModel(view, savedState));
        setFiltering(savedState.filtering === true);
        applyFilterValues(savedState.filters ?? {});
        setFilterInputs(version => version + 1);
        setSearch(savedState.searchText ?? '');
        setAppliedSearch(savedState.searchText ?? '');
        setLayout(getBucketColumns(activeBucket.id, view.id) ?? null);
    };

    const filtersSet = Object.values(filterValues).some(value => value != null && value !== ''
        && !(Array.isArray(value) && value.length === 0));

    // the filter row on or off; the data changes only when there are filters
    const toggleFiltering = () => {
        const change = () => {
            setBucketTableState(activeBucket.id, {filtering: !filtering});
            setFiltering(!filtering);
            // without filters the data stays (and so do the unsaved changes)
            if (filtersSet)
                setPaginationModel(model => ({...model, page: 0}));
        };
        filtersSet ? whenLeaving(change) : change();
    };

    const changeFilter = (field, value) => whenLeaving(() => {
        const values = {...filterValuesRef.current, [field]: value};
        setBucketTableState(activeBucket.id, {filters: values});
        applyFilterValues(values);
        setPaginationModel(model => ({...model, page: 0}));
    }, () => setFilterInputs(version => version + 1));

    useEffect(() => {
        if (activeBucket == null || bucketViews.length === 0) {
            setActiveView(null);
            return;
        }
        startView(getActiveView(bucketViews, getLastActiveView(activeBucket.id)));
        // also when the columns definitions or enums arrive later: the default sort needs them
    }, [activeBucket, bucketViews, columns, enums]);

    const tableColumns = useMemo(() => {
        if (activeView == null || columns == null || enums == null)
            return [];
        const columnsDef = columns.find(c => c.id === activeView.columnsId);
        return prepareTableColumns(columnsDef, bucketTags, enums, users, null, null, null);
    }, [activeView, columns, bucketTags, enums, users]);

    const modifying = isFeatureEnabled(FEATURE_MODIFYING, activeView);
    const reservation = isFeatureEnabled(FEATURE_RESERVATION, activeView);

    // the view's filter, or the rich filter saved for the bucket
    // the view's filter, and the user's own rich filter replacing it (undefined = none)
    const viewLogic = useMemo(() => {
        const filter = activeView != null ? (filters || []).find(f => f.id === activeView.filterId) : null;
        return filter != null ? filter.configuration.logic : null;
    }, [activeView, filters]);
    const ownLogic = useMemo(() => {
        if (activeView == null || activeBucket == null)
            return undefined;
        const saved = getBucketTableState(activeBucket.id);
        return saved.viewId === activeView.id ? saved.logic : undefined;
    }, [activeView, activeBucket, logicVersion]);
    const activeLogic = ownLogic !== undefined ? ownLogic : viewLogic;

    // the rich filter replaces the view's filter for the bucket and view (as in the classic table), from page 1
    const setActiveLogic = logic => whenLeaving(() => {
        setBucketTableState(activeBucket.id, {logic});
        setLogicVersion(version => version + 1);
        setPaginationModel(model => ({...model, page: 0}));
    });

    const gridColumns = useMemo(() => tableColumns.map(column => {
        const gridColumn = toGridColumn(column);
        if (!filtering)
            return gridColumn;
        // room for the filter in the header; a number filter (operator and value) needs more
        const filterWidth = column.type === 'numeric' && column.lookup == null && hasFilter(column) ? 130 : 110;
        return {
            ...gridColumn,
            filterWidth,
            renderHeader: () => <FilterHeader key={filterInputs} column={column} title={column.title}
                                              value={filterValues[column.field]}
                                              onChange={value => changeFilter(column.field, value)}/>
        };
    }), [tableColumns, filtering, filterValues, filterInputs]);
    // the widest content of each column seen in the view: the next pages may widen a column, not narrow it
    const widest = useRef({});
    // a font loaded after the rows: their texts are measured again
    const [fontsVersion, setFontsVersion] = useState(0);
    useEffect(() => {
        const onFonts = () => setFontsVersion(version => version + 1);
        document.fonts.addEventListener('loadingdone', onFonts);
        return () => document.fonts.removeEventListener('loadingdone', onFonts);
    }, []);
    const sizedColumns = useMemo(() => {
        const key = `${startedBucketId}-${activeView?.id}`;
        if (widest.current.key !== key)
            widest.current = {key};
        return gridColumns.map(column => {
            const content = Math.max(widest.current[column.field] ?? MIN_WIDTH, contentWidth(column, rows, theme));
            widest.current[column.field] = content;
            // always the full value: neither the user nor the width of the definition makes it narrower
            const minWidth = column.fullValue ? content : column.minWidth;
            return {
                ...column,
                minWidth,
                width: Math.max(minWidth, layout?.widths?.[column.field]
                    ?? Math.max(column.definedWidth ?? content, column.filterWidth ?? 0))
            };
        });
    }, [gridColumns, rows, theme, startedBucketId, activeView?.id, layout, fontsVersion]);
    // shown columns: the user's choice, else the view's (hidden columns of the columns definition)
    const visibility = useMemo(() => Object.fromEntries(tableColumns.map(column =>
        [column.field, !(layout?.hidden?.[column.field] ?? column.hidden === true)])), [tableColumns, layout]);

    // the columns in the user's order (columns added to the view since go at the end, as in the classic table)
    const orderedFields = useMemo(() => {
        const order = layout?.order ?? [];
        const position = (field, index) => order.indexOf(field) >= 0 ? order.indexOf(field) : order.length + index;
        return tableColumns.map((column, index) => ({field: column.field, position: position(column.field, index)}))
            .sort((a, b) => a.position - b.position).map(entry => entry.field);
    }, [tableColumns, layout]);

    const saveLayout = (order, shown, widths = layout?.widths) => {
        const next = {order, hidden: Object.fromEntries(tableColumns.map(column => [column.field, shown[column.field] === false])), widths};
        setBucketColumns(activeBucket.id, activeView.id, next);
        setLayout(next);
    };

    const toggleColumn = field => saveLayout(orderedFields, {...visibility, [field]: !visibility[field]});

    const moveColumn = (field, by) => {
        const order = [...orderedFields];
        const from = order.indexOf(field);
        const to = from + by;
        if (to < 0 || to >= order.length)
            return;
        order.splice(from, 1);
        order.splice(to, 0, field);
        saveLayout(order, visibility);
    };

    const resetColumns = () => {
        clearBucketColumns(activeBucket.id, activeView.id);
        setLayout(null);
        setColumnsAnchor(null);
    };

    const changedCells = Object.values(pending).filter(entry => !isNew(entry.row))
        .reduce((count, entry) => count + changedColumns(gridColumns, entry.row, entry.original).length, 0);
    const changedRows = Object.keys(pending).length;
    const newRows = Object.values(pending).filter(entry => isNew(entry.row)).length;
    const unsavedText = [
        newRows > 0 && `${newRows} new ${newRows === 1 ? 'row' : 'rows'}`,
        changedRows > newRows && `${changedCells} unsaved ${changedCells === 1 ? 'change' : 'changes'} in ${changedRows - newRows} ${changedRows - newRows === 1 ? 'row' : 'rows'}`
    ].filter(Boolean).join(', ');

    const showError = error => setToast({severity: 'error', message: `${error}`});

    const patchRow = (id, payload) => fetch(getDataByIdUrl(activeBucket, id), getPatchOptions(payload)).then(handleErrors);

    const fetchColumns = () => [...getFetchColumns(tableColumns), ...EXTRA_COLUMNS];

    // the saved rows as the server has them now (Modified at/by), in one request; one row per updateRows (free grid)
    const refreshRows = ids => fetch(`${getDataUrl(activeBucket)}/get?limit=${ids.length}&page=1`,
        getPostOptions({columns: fetchColumns(), logic: {in: [{var: 'id'}, ids]}}))
        .then(handleErrors)
        .then(result => (result.customData || []).forEach(row => apiRef.current.updateRows([row])))
        .catch(showError);

    // the reservations of the rows now (id -> row with the reserved and owner columns), in one request
    const currentReservations = ids => fetch(`${getDataUrl(activeBucket)}/get?limit=${ids.length}&page=1`,
        getPostOptions({columns: EXTRA_COLUMNS, logic: {in: [{var: 'id'}, ids]}}))
        .then(handleErrors)
        .then(result => Object.fromEntries((result.customData || []).map(row => [row[ID], row])));

    // --- unsaved changes

    // the cell being typed in, as if left with Enter: its value goes to the unsaved changes
    const commitOpenCell = async () => {
        const open = () => Object.entries(apiRef.current?.state?.editRows ?? {})
            .flatMap(([id, fields]) => Object.keys(fields).map(field => ({id: Number(id), field})));
        open().forEach(cell => apiRef.current.stopCellEditMode(cell));
        // the grid ends the edit after its next render
        for (let i = 0; i < 50 && open().length > 0; i++)
            await new Promise(resolve => setTimeout(resolve, 10));
    };

    // saves the edited rows one by one; the rows that failed stay unsaved. True when all were saved. Nothing can be
    // edited meanwhile (isCellEditable, Add): the result replaces the unsaved changes.
    const save = async () => {
        if (savingRef.current)
            return false;
        savingRef.current = true;
        setSaving(true);
        try {
            await commitOpenCell();
            return await saveEntries(Object.values(pendingRef.current));
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const saveEntries = async entries => {
        if (entries.length === 0)
            return true;
        const failed = {};
        const errors = [];
        // a row free when loaded may have been reserved by someone else since: the server leaves it unchanged
        // (skipReservedByOthers, "Modified 0 data row(s)")
        const skipped = [];
        let added = 0;
        for (const entry of entries) {
            if (isNew(entry.row)) {
                try {
                    await fetch(getDataUrl(activeBucket), getPostOptions(toNewData(gridColumns, entry.row))).then(handleErrors);
                    // the saved new row leaves; the page is loaded again below (as the classic table does)
                    apiRef.current.updateRows([{[ID]: entry.row[ID], _action: 'delete'}]);
                    added++;
                } catch (error) {
                    failed[entry.row[ID]] = entry;
                    errors.push(`new row: ${error}`);
                }
                continue;
            }
            try {
                const result = await patchRow(entry.row[ID],
                    {...toPatch(gridColumns, entry.row, entry.original),
                        skipReservedByOthers: unlockedRef.current[entry.row[ID]] !== true});
                if (parseInt(result?.message?.match(/\d+/)?.[0], 10) === 0) {
                    failed[entry.row[ID]] = entry;
                    skipped.push(entry.row[ID]);
                }
            } catch (error) {
                failed[entry.row[ID]] = entry;
                errors.push(`row ${entry.row[ID]}: ${error}`);
            }
        }
        if (skipped.length > 0) {
            // who has them, for the message
            const current = await currentReservations(skipped).catch(() => ({}));
            skipped.forEach(id => errors.push(current[id] == null ? `row ${id}: deleted in the meantime`
                : `row ${id}: reserved by ${current[id][OWNER]} in the meantime`));
        }
        pendingRef.current = failed;
        setPending(failed);
        // a saved row is locked again
        setUnlocked(current => Object.fromEntries(Object.keys(current).filter(id => failed[id] != null).map(id => [id, true])));
        const savedIds = entries.filter(entry => !isNew(entry.row)).map(entry => entry.row[ID]).filter(id => failed[id] == null);
        // added rows: the page again (their place in the sort, the count), unless unsaved rows would be lost
        if (added > 0 && Object.keys(failed).length === 0)
            setReloadKey(key => key + 1);
        else if (savedIds.length > 0)
            await refreshRows(savedIds);
        const saved = entries.length - errors.length;
        if (errors.length === 0)
            setToast({severity: 'success', message: `Saved ${saved} ${saved === 1 ? 'row' : 'rows'}`});
        else
            setToast({severity: 'error', message: `Saved ${saved} of ${entries.length} rows. Not saved: ${errors.join('; ')}`});
        return errors.length === 0;
    };

    // the edited cells get their loaded values back
    const discard = () => {
        // one row per call: the free DataGrid refuses several rows at once
        Object.values(pendingRef.current).forEach(entry => apiRef.current.updateRows([isNew(entry.row)
            ? {[ID]: entry.row[ID], _action: 'delete'} : entry.original]));
        pendingRef.current = {};
        setPending({});
        setUnlocked({});
    };

    // another bucket (AccessProvider), view, page… asks first when there are unsaved changes
    useEffect(() => setUnsavedChangesGuard((proceed, cancel) => {
        if (Object.keys(pendingRef.current).length === 0)
            proceed();
        else
            setLeaveRequest({proceed, cancel});
    }), []);

    const answerLeave = async (answer) => {
        const request = leaveRequest;
        if (answer === 'save') {
            if (!(await save()))
                return; // the dialog stays: the user can try again, discard or cancel
        } else if (answer === 'discard') {
            discard();
        }
        setLeaveRequest(null);
        if (answer === 'cancel')
            request.cancel();
        else
            request.proceed();
    };

    // closing or reloading the browser tab: the browser asks
    useEffect(() => {
        if (changedRows === 0)
            return;
        const onBeforeUnload = event => {
            event.preventDefault();
            event.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [changedRows]);

    // a link of the application (settings, management, another project) asks first too, then is followed
    useEffect(() => {
        if (changedRows === 0)
            return;
        let following = false;
        const onClick = event => {
            const link = event.target.closest?.('a[href]');
            if (following || link == null || link.target === '_blank')
                return;
            event.preventDefault();
            event.stopPropagation();
            whenLeaving(() => {
                following = true;
                link.click();
                following = false;
            });
        };
        document.addEventListener('click', onClick, true);
        return () => document.removeEventListener('click', onClick, true);
    }, [changedRows]);

    // Back and Forward of the browser inside the application: the page is put back, then the user is asked. The router
    // numbers its entries (history.state.idx); leaving the application is asked about by the browser (above)
    useEffect(() => {
        if (changedRows === 0)
            return;
        const here = window.history.state?.idx;
        let following = false;
        let returning = false;
        const onPopState = event => {
            const there = event.state?.idx;
            if (following || here == null || there == null)
                return;
            event.stopImmediatePropagation();
            if (returning) {
                returning = false;
                return;
            }
            if (there === here)
                return;
            returning = true;
            window.history.go(here - there);
            whenLeaving(() => {
                following = true;
                window.history.go(there - here);
            });
        };
        // before the listener of the router
        window.addEventListener('popstate', onPopState, true);
        return () => window.removeEventListener('popstate', onPopState, true);
    }, [changedRows > 0]);

    const reload = () => whenLeaving(() => setReloadKey(key => key + 1));

    // the server reserves only a free row: "Modified 0 data row(s)" when someone took it in the meantime
    const reserve = (row, reserved) => whenLeaving(() => patchRow(row[ID], {reserved})
        .then(async result => {
            const done = parseInt(result?.message?.match(/\d+/)?.[0], 10) !== 0;
            if (done)
                setToast({severity: 'success', message: reserved ? `Row ${row[ID]} reserved` : `Row ${row[ID]} released`});
            else {
                const current = (await currentReservations([row[ID]]).catch(() => ({})))[row[ID]];
                setToast({severity: 'error', message: `Row ${row[ID]} not ${reserved ? 'reserved' : 'released'}: `
                    + (current == null ? 'deleted in the meantime'
                        : current[RESERVED] === true ? `reserved by ${current[OWNER]} in the meantime` : 'it has changed in the meantime')});
            }
            setReloadKey(key => key + 1);
        })
        .catch(showError));

    // --- actions on the selected rows, as in the classic table (BucketDataTable.getSelectionActions)

    const selectable = isFeatureEnabled(FEATURE_SELECTION, activeView);
    // as the grid has them: with the edits, and read back after Save
    const selectedRows = () => selection.ids.size === 0 ? []
        : (apiRef.current?.getSortedRows?.() ?? rows).filter(row => selection.ids.has(row[ID]));
    const selectedCount = selectedRows().length;
    // the grid takes the loaded rows after this component is rendered: once more then, so that the toolbar shows the
    // actions of the rows as they are now (Release just after Reserve)
    const [, setRowsTaken] = useState(null);
    useEffect(() => setRowsTaken(rows), [rows]);
    // the clicked row while it is on the page; the checkboxes come first: their actions take its place
    const clickedRow = clickedRowId == null || selectedCount > 0 ? undefined
        : (apiRef.current?.getSortedRows?.() ?? rows).find(row => row[ID] === clickedRowId);

    // the visible data columns in the order of the grid, as {field, title}
    const shownColumns = () => apiRef.current.getVisibleColumns()
        .filter(column => tableColumns.some(c => c.field === column.field))
        .map(column => ({field: column.field, title: column.headerName}));

    // the rows with names instead of ids (tags, enums); for reading (Markdown) also dates and yes/no as in the table
    const readableRows = (rows, columns, forReading) => {
        const byField = Object.fromEntries(tableColumns.map(column => [column.field, column]));
        return rows.map(row => Object.fromEntries(columns.map(column => {
            const definition = byField[column.field];
            let value = row[column.field];
            // an edited date
            if (value instanceof Date && !forReading)
                value = definition.type === 'date' ? formatDay(value) : value.toISOString();
            if (definition.lookup != null && value != null)
                value = definition.lookup[value] ?? value;
            else if (forReading && (definition.type === 'datetime' || definition.type === 'date') && value != null)
                value = new Date(value).toLocaleString();
            else if (forReading && definition.type === 'boolean')
                value = value === true ? '✓' : '';
            return [column.field, value];
        })));
    };

    const copySelectedAsMarkdown = () => {
        const shown = shownColumns();
        const readable = readableRows(selectedRows(), shown, true);
        const count = readable.length;
        copyToClipboard(toMarkdownTable(shown, readable))
            .then(() => setToast({severity: 'success',
                message: `${count} ${count === 1 ? 'row' : 'rows'} copied as a Markdown table`}))
            .catch(showError);
    };

    // --- Import / Export / Generate, as in the classic table

    const exportFileName = () => `${activeBucket.name}-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-')}`;

    // the page as shown (with its unsaved edits, without new rows) or all the rows of the view, search and filters
    const exportRows = allRows => {
        const columns = shownColumns();
        if (!allRows) {
            exportCsv(exportFileName(), columns, readableRows(apiRef.current.getSortedRows().filter(row => !isNew(row)), columns));
            return;
        }
        const {url, payload} = dataRequest(EXPORT_LIMIT, 1);
        fetch(url, getPostOptions(payload))
            .then(handleErrors)
            .then(result => {
                exportCsv(exportFileName(), columns, readableRows(result.customData || [], columns));
                if (result.total > EXPORT_LIMIT)
                    setToast({severity: 'warning', message: `Exported the first ${EXPORT_LIMIT} of ${result.total} rows.`});
            })
            .catch(showError);
    };

    const exportEnabled = isFeatureEnabled(FEATURE_EXPORT, activeView);
    const importEnabled = isFeatureEnabled(FEATURE_IMPORT, activeView);
    const generateEnabled = isFeatureEnabled(FEATURE_GENERATE, activeView);
    const chooseImportExport = action => {
        setImportExportAnchor(null);
        action();
    };

    // after an import or generation the page again (unsaved changes were asked about when the dialog opened)
    const onDataAdded = (title, count) => {
        setImportOpen(false);
        setGenerateOpen(false);
        setReloadKey(key => key + 1);
        setToast({severity: 'success', message: `${title}: ${count} rows`});
    };

    // one request for all the selected rows; the server answers e.g. "Modified 3 data row(s)"
    // query: the parameters of the URL
    const changeSelected = (selected, options, describe, query = '') => whenLeaving(() =>
        fetch(getDataByIdUrl(activeBucket, selected.map(row => row[ID]).join(',')) + query, options)
            .then(handleErrors)
            .then(result => {
                const message = result.message ?? '';
                const count = parseInt(message.match(/\d+/)?.[0], 10);
                setToast({severity: 'success',
                    message: describe != null && !isNaN(count) ? describe(count, selected.length) : message});
                setReloadKey(key => key + 1);
            })
            .catch(showError));

    const reserveSelected = () => changeSelected(selectedRows(), getPatchOptions({reserved: true}),
        (count, selected) => count === selected ? `Reserved ${count} data row(s)`
            : `Reserved ${count} of ${selected} data rows, the others are already reserved`);

    // delete, tag or release rows. Those reserved by someone else are in use (e.g. by a test): the dialog says whose they
    // are and lets the user leave them out; the reservations are read now, the page may have been loaded long ago
    const askAboutRows = (type, selected) => currentReservations(selected.map(row => row[ID]))
        .then(current => {
            const others = selected.filter(row => isReservedByOther(current[row[ID]] ?? row))
                .map(row => ({id: row[ID], owner: (current[row[ID]] ?? row)[OWNER]}));
            if (type === 'release' && others.length === 0)
                changeRows(type, selected, null, true);
            else
                setSelectionDialog({type, rows: selected, others});
        })
        .catch(showError);

    // skipOthers: rows reserved by someone else stay as they are (also one reserved just now)
    const changeRows = (type, selected, tagId, skipOthers) => {
        const describe = verb => (count, all) => `${verb} ${count} data row(s)`
            + (count < all ? `, ${all - count} not: reserved by someone else or deleted in the meantime` : '');
        if (type === 'delete')
            changeSelected(selected, getDeleteOptions(), describe('Removed'), skipOthers ? '?skipReservedByOthers=true' : '');
        else
            changeSelected(selected, getPatchOptions({...(type === 'tag' ? {tagId} : {reserved: false}),
                skipReservedByOthers: skipOthers}), describe(type === 'tag' ? 'Modified' : 'Released'));
    };

    const onSelectionDialogConfirm = (tagId, withOthers) => {
        const {type, rows: selected, others} = selectionDialog;
        setSelectionDialog(null);
        changeRows(type, withOthers ? selected : selected.filter(row => !others.some(other => other.id === row[ID])),
            tagId, !withOthers);
    };

    // --- new rows (Add, as in the classic table): filled in the cells, saved with the other changes

    const creation = isFeatureEnabled(FEATURE_CREATION, activeView);

    // a new row on top of the page; the other rows as the grid has them now (unsaved edits, rows read back after Save)
    const addRow = () => {
        // the lists (tags, enums) start empty as '' (a select takes no undefined)
        const row = {...newRow(), ...Object.fromEntries(gridColumns.filter(column => column.type === 'singleSelect')
            .map(column => [column.field, '']))};
        const next = {...pendingRef.current, [row[ID]]: {original: row, row}};
        pendingRef.current = next;
        setPending(next);
        setRows([row, ...apiRef.current.getSortedRows()]);
        setClickedRowId(row[ID]);
        // the first cell to fill
        const first = gridColumns.find(column => column.editOnAdd && visibility[column.field] !== false);
        if (first != null)
            setTimeout(() => apiRef.current.startCellEditMode({id: row[ID], field: first.field}));
    };

    const removeNewRow = row => {
        const next = {...pendingRef.current};
        delete next[row[ID]];
        pendingRef.current = next;
        setPending(next);
        apiRef.current.updateRows([{[ID]: row[ID], _action: 'delete'}]);
    };

    // --- the actions of the clicked row (reservation, details, history, duplicate, delete)

    // the dialog gives back all the properties of the row: unsaved cells are saved or discarded before it opens
    const openDetails = row => whenLeaving(() => fetch(getDataByIdUrl(activeBucket, row[ID]), getGetOptions())
        .then(handleErrors)
        .then(dataRow => setDetails({open: true, dataRow}))
        .catch(showError));

    // the dialog gives the row back with its properties, changed or not
    // a row reserved by someone else is saved only after "Edit anyway?" (or when unlocked already); any other row
    // isn't changed if someone reserved it in the meantime
    const closeDetails = (dataRow, changed) => {
        setDetails(state => ({...state, open: false}));
        if (!changed)
            return;
        const othersRow = dataRow.reserved === true && dataRow.owner !== getUsername();
        const saveDetails = anyway => whenLeaving(() => patchRow(dataRow.id,
            {properties: dataRow.properties, skipReservedByOthers: !anyway})
            .then(result => {
                if (parseInt(result?.message?.match(/\d+/)?.[0], 10) === 0)
                    return currentReservations([dataRow.id]).catch(() => ({})).then(current => setToast({
                        severity: 'error', message: current[dataRow.id] == null
                            ? `Row ${dataRow.id} not saved: deleted in the meantime`
                            : `Row ${dataRow.id} not saved: reserved by ${current[dataRow.id][OWNER]} in the meantime`
                    }));
                setToast({severity: 'success', message: `Row ${dataRow.id} saved`});
                setReloadKey(key => key + 1);
            })
            .catch(showError));
        if (othersRow && !unlocked[dataRow.id])
            unlockRow(dataRow.id, dataRow.owner, () => saveDetails(true));
        else
            saveDetails(othersRow);
    };

    const openHistory = row => fetch(getDataHistoryUrl(activeBucket, row[ID]), getGetOptions())
        .then(handleErrors)
        .then(result => setHistory({open: true, dataRowId: row[ID], history: result}))
        .catch(showError);

    // a new row with the tag, reservation and properties of this one
    const duplicate = row => whenLeaving(() => fetch(getDataByIdUrl(activeBucket, row[ID]), getGetOptions())
        .then(handleErrors)
        .then(dataRow => fetch(getDataUrl(activeBucket),
            getPostOptions({tagId: dataRow.tagId, reserved: dataRow.reserved, properties: dataRow.properties})))
        .then(handleErrors)
        .then(() => {
            setToast({severity: 'success', message: `Row ${row[ID]} duplicated`});
            setReloadKey(key => key + 1);
        })
        .catch(showError));

    const rowActions = [
        isFeatureEnabled(FEATURE_DETAILS, activeView) &&
        {key: 'details', label: 'Data details', icon: RateReviewOutlined, onClick: openDetails},
        // only a bucket that keeps the history of its data has one to show
        isFeatureEnabled(FEATURE_HISTORY, activeView) && activeBucket?.history === true &&
        {key: 'history', label: 'Data history', icon: History, onClick: openHistory},
        isFeatureEnabled(FEATURE_DUPLICATE, activeView) &&
        {key: 'duplicate', label: 'Duplicate data', icon: DuplicateIcon, onClick: duplicate},
        isFeatureEnabled(FEATURE_REMOVAL, activeView) &&
        {key: 'delete', label: 'Delete', icon: Delete, onClick: row => askAboutRows('delete', [row])}
    ].filter(Boolean);

    // a row reserved by someone else: edited only after the user confirms it
    const unlockRow = (id, owner, then) => setUnlockRequest({id, owner, then});
    const answerUnlock = confirmed => {
        const request = unlockRequest;
        setUnlockRequest(null);
        if (!confirmed || request == null)
            return;
        if (request.id != null)
            setUnlocked(current => ({...current, [request.id]: true}));
        request.then?.();
    };

    // Reserve or Release; a row reserved by someone else: says by whom, with modifying a click unlocks it for editing
    // (after a question, as a double click on its cell)
    const reservationAction = row => {
        if (isMine(row))
            return {key: 'release', label: 'Release', icon: LockOpen, onClick: () => reserve(row, false)};
        if (row[RESERVED] !== true)
            return {key: 'reserve', label: 'Reserve', icon: Lock, onClick: () => reserve(row, true)};
        const label = `Reserved by ${row[OWNER]}`;
        if (unlocked[row[ID]])
            return {key: 'other', label: `${label}, unlocked for editing`, icon: LockOpen, color: 'warning'};
        return modifying
            ? {key: 'other', label: `${label} - click to edit anyway`, icon: Lock, color: 'warning',
                onClick: () => unlockRow(row[ID], row[OWNER])}
            : {key: 'other', label, icon: Lock, color: 'warning'};
    };

    // the actions of one row and of the rows selected with the checkboxes: in the toolbar and in the menu of the right
    // mouse button; one without onClick only says something
    const actionsOfRow = row => isNew(row)
        ? [{key: 'remove', label: 'Remove the new row', icon: Close, disabled: saving, onClick: () => removeNewRow(row)}]
        : [
            ...(reservation ? [reservationAction(row)] : []),
            ...rowActions.map(action => ({...action, onClick: () => action.onClick(row)}))
        ];
    const selectionActions = [
        {key: 'markdown', label: 'Copy as Markdown table', icon: ContentCopy, onClick: copySelectedAsMarkdown},
        modifying && bucketTags.length > 0 &&
        {key: 'tag', label: 'Set tag', icon: LocalOffer, onClick: () => askAboutRows('tag', selectedRows())},
        reservation && {key: 'reserve', label: 'Reserve', icon: Lock, onClick: reserveSelected},
        reservation && {key: 'release', label: 'Release', icon: LockOpen, onClick: () => askAboutRows('release', selectedRows())},
        isFeatureEnabled(FEATURE_REMOVAL, activeView) &&
        {key: 'delete', label: 'Delete', icon: Delete, onClick: () => askAboutRows('delete', selectedRows())}
    ].filter(Boolean);
    const actionButtons = actions => actions.map(({key, label, ...action}) => <ActionButton key={key} title={label} {...action}/>);

    // --- the menu of the right mouse button on a row

    // text selected before the button went down (macOS selects the word under it): the browser's menu copies it
    const onRowMouseDown = event => {
        const selected = window.getSelection();
        textSelected.current = event.button === 2 && !selected.isCollapsed && selected.toString().trim() !== ''
            && selected.containsNode(event.currentTarget, true);
    };

    const onRowContextMenu = event => {
        const keepBrowserMenu = textSelected.current || event.target.closest('.MuiDataGrid-cell--editing') != null;
        textSelected.current = false;
        const id = event.currentTarget.getAttribute('data-id');
        const row = apiRef.current.getSortedRows().find(item => String(item[ID]) === id);
        if (keepBrowserMenu || row == null)
            return;
        event.preventDefault();
        const field = event.target.closest('[data-field]')?.getAttribute('data-field');
        const column = gridColumns.find(item => item.field === field);
        setClickedRowId(row[ID]);
        setRowMenu({open: true, left: event.clientX, top: event.clientY, row, column,
            ofSelection: selection.ids.has(row[ID])});
    };
    const closeRowMenu = () => setRowMenu(menu => ({...menu, open: false}));
    const chooseInRowMenu = action => {
        closeRowMenu();
        // once it is closed: while open it keeps the focus, which copying without HTTPS needs
        setTimeout(action);
    };

    // the value as it is shown; of an icon (yes / no, an enum with icons) what it stands for
    const copyCell = (column, row) => copyToClipboard(shownText(column, row) ?? `${row[column.field]}`)
        .then(() => setToast({severity: 'success', message: `${column.headerName} copied`}))
        .catch(showError);

    // the conditions of the column filters; the data is loaded again only when they change (not when an empty filter
    // row is turned on)
    const columnFilters = useMemo(() => filtering ? filterLogic(tableColumns, filterValues) : [],
        [filtering, tableColumns, filterValues]);
    const columnFiltersKey = JSON.stringify(columnFilters);

    const viewOfBucket = activeView != null && startedBucketId === activeBucket?.id
        && bucketViews.some(view => view.id === activeView.id);

    // the data request of the view, its search, filters and sort: a page of the given size
    const dataRequest = (limit, page, count = true) => {
        const parts = [];
        if (appliedSearch.length > 0)
            parts.push(searchLogic(appliedSearch, bucketTags));
        if (activeLogic != null && Object.keys(activeLogic).length > 0)
            parts.push(activeLogic);
        parts.push(...columnFilters);
        const payload = {
            columns: fetchColumns(),
            logic: parts.length > 0 ? {and: parts} : null
        };
        let url = `${getDataUrl(activeBucket)}/get?limit=${limit}&page=${page}${count ? '&count=true' : ''}`;
        const sorted = sortModel[0];
        const sortColumn = sorted != null ? tableColumns.find(c => c.field === sorted.field) : null;
        if (sortColumn != null)
            url += sorted.sort === 'desc' ? `&sort=desc(${sortColumn.source})` : `&sort=${sortColumn.source}`;
        return {url, payload};
    };

    // loads the page
    useEffect(() => {
        // just after another bucket the view is still the old bucket's one (set by the effect above)
        if (activeBucket == null || activeView == null || tableColumns.length === 0 || !viewOfBucket)
            return;
        let cancelled = false;
        const {pageSize, page} = paginationModel;
        const countKey = `${activeBucket.id}|${JSON.stringify(dataRequest(pageSize, 1).payload.logic)}|${reloadKey}`;
        const known = knownTotal.current?.key === countKey ? knownTotal.current.total : null;
        const {url, payload} = dataRequest(pageSize, page + 1, known == null);

        setLoading(true);
        fetch(url, getPostOptions(payload))
            .then(handleErrors)
            .then(result => {
                if (cancelled)
                    return;
                const total = result.total ?? known ?? 0;
                knownTotal.current = {key: countKey, total};
                // the page may not exist any more (rows removed in the meantime, a page kept from before): the last one
                const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1);
                if (page > lastPage) {
                    setPaginationModel(model => ({...model, page: lastPage}));
                    return;
                }
                setBucketTableState(activeBucket.id, {page});
                // the loaded rows replace the edited ones (the user was asked before)
                setPending({});
                setUnlocked({});
                // the selection is of the page shown (as in the classic table)
                setSelection(NO_SELECTION);
                setRows(result.customData || []);
                setRowCount(total);
            })
            .catch(error => !cancelled && showError(error))
            .finally(() => !cancelled && setLoading(false));
        return () => {
            cancelled = true;
        };
        // by value: the columns definitions, enums and users arrive one after another and each sets the view again
        // with equal values in new objects, which must not load the same page again
    }, [activeBucket?.id, activeView?.id, viewOfBucket, JSON.stringify(getFetchColumns(tableColumns)),
        JSON.stringify(activeLogic), paginationModel.page, paginationModel.pageSize, JSON.stringify(sortModel),
        appliedSearch, reloadKey, columnFiltersKey]);

    // search after a pause in typing; with unsaved changes the user is asked, and staying puts the old text back
    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== appliedSearch)
                whenLeaving(() => {
                    setAppliedSearch(search);
                    // kept for the bucket and view, shared with the classic table
                    setBucketTableState(activeBucket.id, {searchText: search});
                    setPaginationModel(model => ({...model, page: 0}));
                }, () => setSearch(appliedSearch));
        }, 600);
        return () => clearTimeout(timer);
    }, [search]);

    // not while the page is loading: the loaded rows take the place of the ones on the screen, with what was typed there
    const isCellEditable = useCallback(params => saving || loading ? false : isNew(params.row)
            ? params.colDef.editOnAdd
            : modifying && params.colDef.editOnUpdate && (isEditableRow(params.row) || unlocked[params.row[ID]] === true),
        [modifying, unlocked, saving, loading]);

    // double click or Enter in a cell of a locked row: "Edit anyway?", then the cell is edited
    const askToEditCell = (params, event) => {
        if (saving || loading || isNew(params.row) || !modifying || !params.colDef.editOnUpdate || !isReservedByOther(params.row)
            || unlocked[params.row[ID]])
            return;
        if (event.type === 'keydown' && event.key !== 'Enter')
            return;
        event.defaultMuiPrevented = true;
        unlockRow(params.row[ID], params.row[OWNER],
            () => setTimeout(() => apiRef.current.startCellEditMode({id: params.id, field: params.field})));
    };

    // an edited cell is kept in the browser until Save; a cell edited back to its loaded value isn't a change
    const processRowUpdate = (newRow, oldRow) => {
        const id = newRow[ID];
        const original = pendingRef.current[id]?.original ?? oldRow;
        const next = {...pendingRef.current};
        if (!isNew(newRow) && changedColumns(gridColumns, newRow, original).length === 0)
            delete next[id];
        else
            next[id] = {original, row: newRow};
        pendingRef.current = next;
        setPending(next);
        return newRow;
    };

    const isChangedCell = params => {
        const entry = pending[params.id];
        return entry != null && params.colDef.editable && !sameValue(params.colDef, entry.original[params.field], entry.row[params.field])
            && !(isNew(entry.row) && isEmptyValue(entry.row[params.field]));
    };

    const onKeyDown = event => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
            event.preventDefault();
            save();
        }
    };

    if (activeBucket == null && buckets.length === 0)
        return <MissingBucketTable/>;
    if (activeBucket == null)
        return <div/>;
    if (activeView == null)
        return <MissingActiveView/>;

    return (
        <Box sx={{height: 'calc(100vh - 74px)', display: 'flex', flexDirection: 'column'}} onKeyDownCapture={onKeyDown}>
            <Box sx={{display: 'flex', alignItems: 'center', gap: 1, pr: 1, ...TOOLBAR_ICONS,
                backgroundColor: getTableToolbarBackgroundColor(theme)}}>
                {/* the tags of the bucket, before the view selector as in the classic table */}
                {isFeatureEnabled(FEATURE_AVAILABLE_TAGS, activeView) &&
                    <Box sx={{flexGrow: 0}}><AvailableTagsDialog bucketTags={bucketTags}/></Box>}
                <Box sx={{flexGrow: 0}}>
                    <ViewMenuSelector views={bucketViews} activeView={activeView} onChange={view => whenLeaving(() => {
                        setLastActiveView(activeBucket.id, view.id);
                        startView(view);
                    })}/>
                </Box>
                {clickedRow != null && actionButtons(actionsOfRow(clickedRow))}
                {selectedCount > 0 &&
                    <>
                        <Chip size="small" color="secondary"
                              label={`${selectedCount} ${selectedCount === 1 ? 'row' : 'rows'} selected`}
                              onDelete={() => setSelection(NO_SELECTION)}/>
                        {actionButtons(selectionActions)}
                    </>}
                {changedRows > 0 &&
                    <>
                        {/* black text in both themes, as on "rows selected" (the theme would make it white in the light one) */}
                        <Chip size="small" color="warning" sx={{color: 'secondary.contrastText'}} label={unsavedText}/>
                        <Button size="small" variant="contained" color="secondary" disabled={saving} onClick={save}
                                startIcon={<Save/>}>Save</Button>
                        <Button size="small" color="inherit" disabled={saving} onClick={discard}
                                startIcon={<Undo/>}>Discard</Button>
                    </>}
                <Box sx={{flexGrow: 1}}/>
                {isFeatureEnabled(FEATURE_SEARCH, activeView) &&
                    <TextField size="small" variant="standard" placeholder="Search properties, id, tag" value={search}
                               onChange={event => setSearch(event.target.value)} sx={{width: 350}}
                               InputProps={{
                                   startAdornment: <InputAdornment position="start">
                                       <SearchIcon fontSize="small"/>
                                   </InputAdornment>,
                                   endAdornment: <InputAdornment position="end">
                                       <Tooltip title="Clear search">
                                           <span>
                                               <IconButton size="small" disabled={search === ''}
                                                           onClick={() => setSearch('')}>
                                                   <Close fontSize="small"/>
                                               </IconButton>
                                           </span>
                                       </Tooltip>
                                   </InputAdornment>
                               }}/>}
                {creation &&
                    <Tooltip title="Add">
                        <span><IconButton aria-label="Add" disabled={saving || loading} onClick={addRow}><AddBox/></IconButton></span>
                    </Tooltip>}
                <Tooltip title="Refresh">
                    <IconButton onClick={reload}><Refresh/></IconButton>
                </Tooltip>
                <Tooltip title="Show columns">
                    <IconButton onClick={event => setColumnsAnchor(event.currentTarget)}><ViewColumn/></IconButton>
                </Tooltip>
                <Menu anchorEl={columnsAnchor} open={columnsAnchor != null} onClose={() => setColumnsAnchor(null)}>
                    <MenuItem disabled style={{opacity: 1, fontWeight: 600, fontSize: 12}}>Add or remove columns</MenuItem>
                    {orderedFields.map((field, index) => {
                        const column = tableColumns.find(c => c.field === field);
                        return (
                            <MenuItem key={field} dense onClick={() => toggleColumn(field)} sx={{pr: 1}}>
                                <Checkbox size="small" color={checkboxColor} checked={visibility[field]} sx={{p: 0.5, mr: 1}}/>
                                <ListItemText primary={column.title} sx={{mr: 2}}/>
                                <IconButton size="small" disabled={index === 0} title="Move up"
                                            onClick={event => {
                                                event.stopPropagation();
                                                moveColumn(field, -1);
                                            }}><ArrowUpward fontSize="inherit"/></IconButton>
                                <IconButton size="small" disabled={index === orderedFields.length - 1} title="Move down"
                                            onClick={event => {
                                                event.stopPropagation();
                                                moveColumn(field, 1);
                                            }}><ArrowDownward fontSize="inherit"/></IconButton>
                            </MenuItem>
                        );
                    })}
                    <Divider/>
                    <MenuItem disabled={layout == null} onClick={resetColumns}>
                        <ListItemIcon><SettingsBackupRestore fontSize="small"/></ListItemIcon>
                        Reset columns
                    </MenuItem>
                </Menu>
                {(exportEnabled || importEnabled || generateEnabled) &&
                    <Tooltip title={[importEnabled && 'Import', exportEnabled && 'Export', generateEnabled && 'Generate']
                        .filter(Boolean).join(' / ')}>
                        <IconButton onClick={event => setImportExportAnchor(event.currentTarget)}><ImportExport/></IconButton>
                    </Tooltip>}
                <Menu anchorEl={importExportAnchor} open={importExportAnchor != null} onClose={() => setImportExportAnchor(null)}>
                    {exportEnabled &&
                        <MenuItem onClick={() => chooseImportExport(() => exportRows(false))}>Export CSV - current page</MenuItem>}
                    {exportEnabled &&
                        <MenuItem onClick={() => chooseImportExport(() => exportRows(true))}>Export CSV - all matching rows</MenuItem>}
                    {exportEnabled && (importEnabled || generateEnabled) && <Divider/>}
                    {importEnabled &&
                        <MenuItem onClick={() => chooseImportExport(() => whenLeaving(() => setImportOpen(true)))}>Import CSV…</MenuItem>}
                    {generateEnabled &&
                        <MenuItem onClick={() => chooseImportExport(() => whenLeaving(() => setGenerateOpen(true)))}>Generate data…</MenuItem>}
                </Menu>
                {(isFeatureEnabled(FEATURE_TASKS, activeView) || reservation) &&
                    <Tooltip title="Task execution">
                        {/* the tasks change data and the page is loaded again: unsaved changes are asked about first */}
                        <IconButton onClick={() => whenLeaving(() => setTasksOpen(true))}><EditNote/></IconButton>
                    </Tooltip>}
                {isFeatureEnabled(FEATURE_RICH_FILTER, activeView) &&
                    <Tooltip title={ownLogic !== undefined ? "Rich filter (changed)" : "Rich filter"}>
                        <IconButton onClick={() => setRichFilterOpen(true)}>
                            <FilterAlt color={activeLogic != null ? 'secondary' : undefined}/>
                        </IconButton>
                    </Tooltip>}
                {isFeatureEnabled(FEATURE_FILTER, activeView) &&
                    <Tooltip title="Enable/disable filter">
                        <IconButton onClick={toggleFiltering}>
                            <FilterList color={filtering && filtersSet ? 'secondary' : undefined}/>
                        </IconButton>
                    </Tooltip>}
                <Tooltip title="Back to the classic table">
                    <IconButton onClick={() => whenLeaving(onSwitchToTable)}><TableRows/></IconButton>
                </Tooltip>
            </Box>
            {viewOfBucket && <DataGrid
                key={`${activeBucket.id}-${activeView.id}`}
                apiRef={apiRef}
                rows={rows}
                columns={orderedFields.map(field => sizedColumns.find(column => column.field === field)).filter(Boolean)}
                // the columns are chosen in the toolbar (Show columns) and sorted by their titles: no menu in the headers
                disableColumnMenu
                columnVisibilityModel={visibility}
                onColumnWidthChange={({colDef, width}) => tableColumns.some(column => column.field === colDef.field)
                    && saveLayout(orderedFields, visibility, {...layout?.widths, [colDef.field]: Math.round(width)})}
                getRowId={row => row[ID]}
                rowCount={rowCount}
                loading={loading}
                density="compact"
                // the filter row under the titles needs a higher header (compact density takes 0.7 of it)
                columnHeaderHeight={filtering ? 100 : 56}
                paginationMode="server"
                sortingMode="server"
                paginationModel={paginationModel}
                onPaginationModelChange={model => whenLeaving(() => {
                    // the page size is kept for the bucket, shared with the classic table
                    if (model.pageSize !== paginationModel.pageSize)
                        setBucketPageSize(activeBucket.id, model.pageSize);
                    setPaginationModel(model);
                })}
                pageSizeOptions={PAGE_SIZES}
                slots={GRID_ICONS}
                slotProps={{
                    row: {onMouseDown: onRowMouseDown, onContextMenu: onRowContextMenu},
                    // first and last page, as in the classic table
                    basePagination: {material: {showFirstButton: true, showLastButton: true}},
                    // the selection of rows and an edited yes / no, as in Settings
                    baseCheckbox: {material: {color: checkboxColor}}
                }}
                sortModel={sortModel}
                onSortModelChange={model => whenLeaving(() => {
                    setSortModel(model);
                    saveSort(model);
                    // another order starts on its first page (as in the classic table)
                    setPaginationModel(current => ({...current, page: 0}));
                })}
                disableColumnFilter
                disableRowSelectionOnClick
                checkboxSelection={selectable}
                isRowSelectable={params => !isNew(params.row)}
                rowSelectionModel={selection}
                onRowSelectionModelChange={setSelection}
                // the toolbar shows the count with the actions
                hideFooterSelectedRowCount
                isCellEditable={isCellEditable}
                onCellDoubleClick={(params, event) => {
                    askToEditCell(params, event);
                    // a cell that isn't edited: its whole text gets selected, ready to copy (as in the classic table)
                    if (!event.defaultMuiPrevented && !params.isEditable && params.field !== '__check__')
                        selectCellText(event);
                    // an edited one: the text in its editor, once it is there
                    else if (params.isEditable)
                        setTimeout(() => apiRef.current?.getCellElement(params.id, params.field)
                            ?.querySelector('input[type="text"], input[type="number"]')?.select());
                }}
                onRowClick={({id}) => setClickedRowId(id)}
                onCellKeyDown={(params, event) => {
                    askToEditCell(params, event);
                    // Space and Escape in a cell select the row and clear it, as in Settings; not the keys of an editor,
                    // a button or a checkbox
                    if (event.target !== event.currentTarget || params.field === '__check__'
                        || event.shiftKey || (event.key !== ' ' && event.key !== 'Escape'))
                        return;
                    event.preventDefault();
                    setClickedRowId(event.key === ' ' ? params.id : null);
                }}
                processRowUpdate={processRowUpdate}
                onProcessRowUpdateError={showError}
                getRowClassName={params => [
                    params.indexRelativeToCurrentPage % 2 === 1 ? 'row-odd' : 'row-even',
                    isMine(params.row) ? 'row-mine' : '',
                    isNew(params.row) ? 'row-new' : '',
                    params.id === clickedRow?.[ID] || (rowMenu.open && params.id === rowMenu.row[ID]) ? 'row-clicked' : ''
                ].join(' ')}
                getCellClassName={params => [
                    params.isEditable ? 'cell-editable' : '',
                    isChangedCell(params) ? 'cell-changed' : ''
                ].join(' ')}
                sx={{
                    ...TABLE_ICONS,
                    flexGrow: 1,
                    border: 0,
                    borderRadius: 0,
                    // scrollbars in the theme's mode (a light one in the dark theme otherwise)
                    colorScheme: theme.palette.mode,
                    // the header and the rows in the colours of the classic table (MaterialTableHelper)
                    '--DataGrid-containerBackground': getTableHeaderBackgroundColor(theme),
                    '& .MuiDataGrid-columnHeader': {backgroundColor: getTableHeaderBackgroundColor(theme)},
                    // the title and the filter of a column take the width of the header
                    '& .MuiDataGrid-columnHeaderTitleContainerContent': {flex: 1, minWidth: 0},
                    '& .row-odd': {backgroundColor: rowColor(theme, 0.04)},
                    '& .row-even': {backgroundColor: rowColor(theme, 0.02)},
                    '& .row-odd:hover, & .row-even:hover': {backgroundColor: rowColor(theme, 0.08)},
                    // a tint over the stripe, so reserved rows keep it
                    '& .row-mine': {
                        backgroundImage: `linear-gradient(${alpha(theme.palette.secondary.main, 0.08)}, ${alpha(theme.palette.secondary.main, 0.08)})`,
                        boxShadow: `inset 3px 0 0 ${theme.palette.secondary.main}`
                    },
                    '& .row-new': {boxShadow: `inset 3px 0 0 ${theme.palette.success.main}`},
                    // the colours of the selected row in Settings
                    '& .row-clicked': {
                        backgroundImage: `linear-gradient(${clickedTint}, ${clickedTint})`,
                        boxShadow: `inset 3px 0 0 ${theme.palette.primary.main}`
                    },
                    // the row is marked, so a clicked cell needs no frame; the keyboard still shows where it is
                    '& .MuiDataGrid-cell:not(.MuiDataGrid-cell--editing):focus:not(:focus-visible)': {outline: 'none'},
                    '& .cell-editable': {cursor: 'text'},
                    '& .cell-editable:hover': {
                        outline: `1px dashed ${alpha(theme.palette.secondary.main, 0.7)}`,
                        outlineOffset: '-2px'
                    },
                    '& .cell-changed': {
                        backgroundColor: alpha(theme.palette.warning.main, 0.22),
                        fontWeight: 500
                    }
                }}
            />}
            <Menu open={rowMenu.open} onClose={closeRowMenu} anchorReference="anchorPosition"
                  anchorPosition={rowMenu.row != null ? {left: rowMenu.left, top: rowMenu.top} : undefined}
                  // the right button outside closes it too, without the browser's menu
                  onContextMenu={event => {
                      event.preventDefault();
                      closeRowMenu();
                  }}>
                {rowMenu.ofSelection &&
                    <MenuItem disabled dense style={{opacity: 1, fontWeight: 600}}>
                        {`${selectedCount} ${selectedCount === 1 ? 'row' : 'rows'} selected`}
                    </MenuItem>}
                {rowMenu.row != null && (rowMenu.ofSelection ? selectionActions : actionsOfRow(rowMenu.row))
                    .map(({key, label, icon: Icon, color, disabled, onClick}) =>
                        <MenuItem key={key} dense disabled={disabled === true || onClick == null} onClick={() => chooseInRowMenu(onClick)}>
                            <ListItemIcon><Icon fontSize="small" color={color}/></ListItemIcon>
                            {label}
                        </MenuItem>)}
                {rowMenu.column != null && <Divider/>}
                {rowMenu.column != null &&
                    <MenuItem dense disabled={isEmptyValue(rowMenu.row[rowMenu.column.field])}
                              onClick={() => chooseInRowMenu(() => copyCell(rowMenu.column, rowMenu.row))}>
                        <ListItemIcon><ContentCopy fontSize="small"/></ListItemIcon>
                        {`Copy ${rowMenu.column.headerName}`}
                    </MenuItem>}
            </Menu>
            <Dialog open={leaveRequest != null} onClose={() => answerLeave('cancel')}>
                <DialogTitle>Unsaved changes</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        {`You have ${unsavedText}. Save them before you go on?`}
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => answerLeave('cancel')} disabled={saving}>Cancel</Button>
                    <Button onClick={() => answerLeave('discard')} disabled={saving} color="warning">Don't save</Button>
                    <Button onClick={() => answerLeave('save')} disabled={saving} variant="contained" color="secondary">Save</Button>
                </DialogActions>
            </Dialog>
            <Dialog open={unlockRequest != null} onClose={() => answerUnlock(false)}>
                <DialogTitle>Row reserved by someone else</DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        {unlockRequest != null && `Row ${unlockRequest.id} is reserved by ${unlockRequest.owner} and may be in use`
                            + ` (e.g. by a test). Edit it anyway? It stays reserved by ${unlockRequest.owner};`
                            + ' the history shows who changed it.'}
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => answerUnlock(false)}>Cancel</Button>
                    <Button onClick={() => answerUnlock(true)} variant="contained" color="warning">Edit anyway</Button>
                </DialogActions>
            </Dialog>
            <SelectedRowsDialog
                action={selectionDialog}
                tags={bucketTags}
                onClose={() => setSelectionDialog(null)}
                onConfirm={onSelectionDialogConfirm}
            />

            <TaskExecutionDialog
                bucket={activeBucket}
                open={tasksOpen}
                onClose={() => setTasksOpen(false)}
                reload={() => {
                    setPaginationModel(model => ({...model, page: 0}));
                    setReloadKey(key => key + 1);
                }}
                activeLogic={activeLogic}
                tasksEnabled={isFeatureEnabled(FEATURE_TASKS, activeView)}
                reservationEnabled={reservation}
            />

            <RichFilterDialog
                bucket={activeBucket}
                open={richFilterOpen}
                onClose={() => setRichFilterOpen(false)}
                activeLogic={activeLogic}
                setActiveLogic={setActiveLogic}
                viewLogic={viewLogic}
                changed={ownLogic !== undefined}
                onReset={() => setActiveLogic(undefined)}
            />

            <ImportDataDialog
                open={importOpen}
                bucket={activeBucket}
                columns={tableColumns}
                onClose={() => setImportOpen(false)}
                onImported={count => onDataAdded('Imported', count)}
            />

            <GenerateDataDialog
                open={generateOpen}
                bucket={activeBucket}
                columns={tableColumns}
                tags={bucketTags}
                onClose={() => setGenerateOpen(false)}
                onGenerated={count => onDataAdded('Generated', count)}
            />

            <DataDetailsDialog
                bucket={activeBucket}
                open={details.open}
                dataRow={details.dataRow}
                tags={tags}
                onChange={closeDetails}
            />

            <DataHistoryDialog
                bucket={activeBucket}
                dataRowId={history.dataRowId}
                history={history.history}
                tags={tags}
                open={history.open}
                onClose={() => setHistory(state => ({...state, open: false}))}
            />

            <Snackbar key={toastNumber.current} open={toast != null} autoHideDuration={toast?.severity === 'error' ? null : 3000}
                      onClose={(event, reason) => reason !== 'clickaway' && setToast(null)}
                      anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}>
                {toast != null ?
                    <Alert severity={toast.severity} elevation={6} onClose={() => setToast(null)}>
                        {toast.message}
                    </Alert> : <span/>}
            </Snackbar>
        </Box>
    );
}
