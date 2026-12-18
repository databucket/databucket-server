import React, {useContext, useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {DataGrid, GridRowModes, useGridApiContext, useGridApiRef, useGridSelector} from '@mui/x-data-grid';
import {
    Box,
    Checkbox,
    IconButton,
    InputAdornment,
    InputBase,
    MenuItem,
    Select,
    TextField,
    Tooltip,
    Typography,
    useTheme
} from '@mui/material';
import {alpha, darken, lighten} from '@mui/material/styles';
import AddBox from '@mui/icons-material/AddBox';
import Check from '@mui/icons-material/Check';
import Close from '@mui/icons-material/Close';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Edit from '@mui/icons-material/Edit';
import FilterList from '@mui/icons-material/FilterList';
import Refresh from '@mui/icons-material/Refresh';
import Remove from '@mui/icons-material/Remove';
import SearchIcon from '@mui/icons-material/Search';
import {FilterHeader, hasFilter, parseNumberFilter} from '../data/GridColumnFilter';
import {getTablePageSize, getTableState, setTablePageSize, setTableState} from '../../utils/ConfigurationStorage';
import {
    getPageSizeOptions,
    getTableHeaderBackgroundColor,
    getTableToolbarBackgroundColor, GRID_SCROLLBARS, NO_CLICK_FRAME, TABLE_ICONS, TABLE_TOOLBAR_HEIGHT, TOOLBAR_ICONS
} from '../../utils/TableHelper';
import {selectCellText} from '../../utils/TableCellSelect';
import RowMenu, {useRowMenu} from './RowMenu';
import {EditedRowContext} from './EditedRow';

// A table of Settings and Management (all its rows are in the browser) in MUI X DataGrid. It takes
// the same definitions: columns (StandardColumns: title, field, type, editable, lookup, render, editComponent, filtering,
// searchable, sorting, validate, also minWidth / width and tooltip of the header) and editable {onRowAdd, onRowUpdate, onRowDelete}, functions returning a promise; a rejected one
// leaves the row as it is being edited; rowActions: more buttons of a row [{title, icon, onClick(row, event), afterEdit}],
// before Edit or between Edit and Delete; toolbarActions: the same for the toolbar; editable.isDeletable(row), deleteText:
// the question of a deleted row. editPlaceholder and editHelp (shown while the field has the focus) are of a text field. One row at a time is added, edited or deleted (the question is in the row).
// Search, filters, sort (by the name at first) and page are kept until the browser tab is closed, rows per page permanently,
// under tableKey.
//
// A list edited in a dialog (ListGrid) uses it without tableKey (nothing is kept), paging and filters; onMoveRow(from id,
// to id): its rows can be dragged onto another one; isWarning(row): a tinted row.
//
// The actions of a row are next to the title: of the row selected with a click or Space (Escape unselects it). Save and
// Cancel of the edited or deleted row are in the row. They are also in the menu of the right mouse button (RowMenu).
// A list in a dialog has a column of the actions instead.
//
// data: null while it is loading - no rows yet, and none can be added (an added row goes into the loaded list).
//
// The rows are searched, filtered, sorted and paged here (the grid gets one page): the free grid filters one column only,
// and a new row has to stay at the top whatever the sort is.

const NEW_ID = '__new';
const ACTIONS = '__actions';
const NO_ACTIONS = [];

// Save and Cancel of a row lie over its right end, in the colour of the row: their column is (almost) without width
const CONFIRM_OVER_ROW = {
    [`& .MuiDataGrid-cell[data-field="${ACTIONS}"], & .MuiDataGrid-columnHeader[data-field="${ACTIONS}"]`]: {
        padding: 0, minWidth: 0, overflow: 'visible', outline: 'none !important'
    },
    [`& .MuiDataGrid-columnHeader[data-field="${ACTIONS}"] .MuiDataGrid-columnSeparator`]: {display: 'none'},
    '& .row-confirm': {
        position: 'absolute', top: 0, bottom: 0, right: 0, display: 'flex', alignItems: 'center', pl: 5, pr: 1.5,
        backgroundColor: 'inherit', backgroundImage: 'inherit',
        // the cells fade out under the left end
        maskImage: 'linear-gradient(90deg, transparent, #000 32px)'
    }
};
const NO_ROWS = [];

// the same pause after typing as in the other tables
export const SEARCH_DELAY = 700;

const collator = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

const isEmpty = value => value == null || value === '' || (Array.isArray(value) && value.length === 0);

const isDate = column => column.type === 'datetime' || column.type === 'date';

// what the user sees in a cell (for the search and the sort)
export const cellText = (column, row) => {
    const value = row[column.field];
    if (value == null)
        return '';
    if (column.lookup != null)
        return String(column.lookup[value] ?? value);
    if (isDate(column))
        return new Date(value).toLocaleString();
    return String(value);
};

export const matchesSearch = (columns, row, text) => columns.some(column => column.searchable !== false && column.type !== 'boolean'
    && cellText(column, row).toLowerCase().includes(text));

const NUMBER_TESTS = {
    '=': (a, b) => a === b,
    '!=': (a, b) => a !== b,
    '>': (a, b) => a > b,
    '>=': (a, b) => a >= b,
    '<': (a, b) => a < b,
    '<=': (a, b) => a <= b
};

const matchesFilter = (column, row, filter) => {
    if (isEmpty(filter))
        return true;
    const value = row[column.field];
    if (column.lookup != null)
        return filter.includes(String(value));
    if (column.type === 'boolean')
        return (value === true) === (filter === 'checked');
    if (column.type === 'numeric') {
        const {operator, number} = parseNumberFilter(filter);
        const limit = parseFloat(number);
        return isNaN(limit) || (value != null && NUMBER_TESTS[operator](Number(value), limit));
    }
    return cellText(column, row).toLowerCase().includes(String(filter).toLowerCase());
};

export const compareRows = (column, a, b) => {
    if (column.type === 'numeric' && column.lookup == null)
        return (a[column.field] ?? -Infinity) - (b[column.field] ?? -Infinity) || 0;
    if (isDate(column))
        return (Date.parse(a[column.field]) || 0) - (Date.parse(b[column.field]) || 0);
    return collator.compare(cellText(column, a), cellText(column, b));
};

// a table starts sorted by the names (users: the user names), also in the select dialogs
export const isNameColumn = column => column.field === 'name' || column.field === 'username';

const orderByName = columns => {
    const colId = columns.findIndex(isNameColumn);
    return colId >= 0 ? {colId, ord: 'asc'} : null;
};

const validity = (column, row) => column.validate != null ? column.validate(row) : {isValid: true};

// the background of a row (all the grids): the light theme a little darker, so that the table isn't the brightest part
export const rowColor = (theme, amount) => theme.palette.mode === 'light'
    ? darken(theme.palette.background.default, amount + 0.02)
    : lighten(theme.palette.background.default, amount);

// a plain <Table> (where a grid doesn't fit) in the colours of the grids...
export const tableColors = theme => ({
    '& .MuiTableCell-head': {backgroundColor: getTableHeaderBackgroundColor(theme)},
    '& .MuiTableBody-root .MuiTableRow-root:nth-of-type(odd)': {backgroundColor: rowColor(theme, 0.02)},
    '& .MuiTableBody-root .MuiTableRow-root:nth-of-type(even)': {backgroundColor: rowColor(theme, 0.04)},
    '& .MuiTableBody-root .MuiTableRow-root:nth-of-type(n):hover': {backgroundColor: rowColor(theme, 0.08)}
});

// ...and with their heights, paddings, icons and the size of the text (also in the fields)
export const tableStyle = theme => ({
    ...tableColors(theme),
    ...TABLE_ICONS,
    '& .MuiInputBase-root': {fontSize: 'inherit'},
    '& .MuiTextField-root': {verticalAlign: 'middle'},
    '& .MuiTableCell-root': {px: '10px', py: '4px', height: 36},
    '& .MuiTableHead-root .MuiTableCell-root': {height: 39}
});

// the text field of an edited row; its name is the title of the column
const TextEditCell = ({id, field, value, hasFocus, column}) => {
    const apiRef = useGridApiContext();
    const input = useRef(null);
    // a state of its own: the value comes back from the grid later, which would move the cursor
    const [text, setText] = useState(value ?? '');
    useLayoutEffect(() => {
        if (hasFocus)
            input.current?.focus();
    }, [hasFocus]);
    return (
        <Tooltip title={column.editHelp ?? ''} open={column.editHelp != null && hasFocus} disableInteractive>
            <Box sx={{width: '100%', height: '100%'}}>
                <InputBase fullWidth inputRef={input} value={text} placeholder={column.editPlaceholder ?? column.title}
                           inputProps={{'aria-label': column.title}}
                           onChange={event => {
                               setText(event.target.value);
                               apiRef.current.setEditCellValue({id, field, value: event.target.value});
                           }}
                           sx={{px: 1, fontSize: 'inherit', height: '100%'}}/>
            </Box>
        </Tooltip>
    );
};

// a whole number; empty = null. validate of the column gives {isValid, helperText}: a wrong value is red and not saved
const NumberEditCell = ({id, field, value, row, hasFocus, column}) => {
    const apiRef = useGridApiContext();
    const input = useRef(null);
    const [text, setText] = useState(value ?? '');
    useLayoutEffect(() => {
        if (hasFocus)
            input.current?.focus();
    }, [hasFocus]);
    const {isValid, helperText} = validity(column, {...row, [field]: value});
    return (
        <Tooltip title={isValid ? '' : helperText} open={!isValid} disableInteractive>
            <InputBase fullWidth type="number" inputRef={input} value={text} error={!isValid}
                       placeholder={column.editPlaceholder ?? column.title} inputProps={{'aria-label': column.title}}
                       onChange={event => {
                           setText(event.target.value);
                           apiRef.current.setEditCellValue({id, field,
                               value: event.target.value === '' ? null : Number(event.target.value)});
                       }}
                       sx={{px: 1, fontSize: 'inherit', height: '100%', '&.Mui-error': {color: 'error.main'}}}/>
        </Tooltip>
    );
};

// the value of a date and time field: local time, without the seconds
export const toLocalInput = value => {
    const date = value != null && value !== '' ? new Date(value) : null;
    return date == null || isNaN(date) ? ''
        : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// empty = null
const DateTimeEditCell = ({id, field, value, hasFocus, column}) => {
    const apiRef = useGridApiContext();
    const input = useRef(null);
    const [text, setText] = useState(toLocalInput(value));
    useLayoutEffect(() => {
        if (hasFocus)
            input.current?.focus();
    }, [hasFocus]);
    return (
        <InputBase fullWidth type="datetime-local" inputRef={input} value={text}
                   // a year of 4 digits
                   inputProps={{'aria-label': column.title, max: '9999-12-31T23:59'}}
                   onChange={event => {
                       setText(event.target.value);
                       apiRef.current.setEditCellValue({id, field,
                           value: event.target.value === '' ? null : new Date(event.target.value).toISOString()});
                   }}
                   sx={{px: 1, fontSize: 'inherit', height: '100%'}}/>
    );
};

// Tab moves the focus of the grid to the next cell; its control takes it, unless it is inside already (also in an open
// list or dialog of the cell)
const useCellFocus = hasFocus => {
    const box = useRef(null);
    useLayoutEffect(() => {
        const current = document.activeElement;
        if (hasFocus && !box.current?.contains(current) && current?.closest('.MuiModal-root') == null)
            box.current?.querySelector('[role="combobox"], input, button')?.focus();
    }, [hasFocus]);
    return box;
};

// the checkboxes and radio buttons (also of the bucket table): orange is too pale in the light theme
export const useCheckColor = () => useTheme().palette.mode === 'dark' ? 'secondary' : 'primary';

// the keys of an editor are its own (Enter, Escape), except Tab pressed in the cell itself (not in its list or dialog)
const keepKeys = event => {
    if (event.key !== 'Tab' || !event.currentTarget.contains(event.target))
        event.stopPropagation();
};

const BooleanEditCell = ({id, field, value, hasFocus, title}) => {
    const apiRef = useGridApiContext();
    const box = useCellFocus(hasFocus);
    const color = useCheckColor();
    return <Checkbox ref={box} size="small" color={color} checked={value === true} inputProps={{'aria-label': title}}
                     onChange={event => apiRef.current.setEditCellValue({id, field, value: event.target.checked})}/>;
};

// yes / no, as in the other tables
export const BooleanCell = ({value}) => value === true
    ? <Check fontSize="small" titleAccess="Yes" sx={{verticalAlign: 'middle'}}/>
    : <Remove fontSize="small" titleAccess="No" sx={{verticalAlign: 'middle'}}/>;

// a choice from the lookup of the column {value: text}; its keys are texts, a number or an id gets a number again
const LookupEditCell = ({id, field, value, hasFocus, column, cellMode}) => {
    const apiRef = useGridApiContext();
    const box = useCellFocus(hasFocus);
    // a cell edited alone (a list): the choice is its value at once
    const change = key => Promise.resolve(apiRef.current.setEditCellValue({id, field,
        value: (column.type === 'numeric' || field.endsWith('Id')) && /^\d+$/.test(key) ? Number(key) : key}))
        .then(() => cellMode && apiRef.current.getCellMode(id, field) === 'edit' && apiRef.current.stopCellEditMode({id, field}));
    return (
        // keys pressed in the list (Enter, Escape) are of the list, not of the row
        <Box ref={box} sx={{width: '100%'}} onKeyDown={keepKeys}>
            <Select variant="standard" disableUnderline fullWidth defaultOpen={cellMode === true}
                    value={column.lookup[value] !== undefined ? String(value) : ''}
                    onChange={event => change(event.target.value)}
                    SelectDisplayProps={{'aria-label': column.title}} sx={{px: 1, fontSize: 'inherit'}}>
                {Object.entries(column.lookup).map(([key, text]) => <MenuItem key={key} value={key} dense>{text}</MenuItem>)}
            </Select>
        </Box>
    );
};

// an editor of the column definition (editComponent), e.g. the dialog "Select buckets". Keys pressed in its dialog don't
// reach the grid (Enter would save the row, Escape cancel it)
// extras: values set by the editor for other columns, not taken over yet (a list edited by cells)
const CustomEditCell = ({id, field, row, value, hasFocus, column, onRowDataChange, extras}) => {
    const apiRef = useGridApiContext();
    const box = useCellFocus(hasFocus);
    // drawn again when another cell of the row changes: an editor may depend on it (the items of an enum on its icons)
    useGridSelector(apiRef, () => apiRef.current.state.editRows[id]);
    const rowData = {...row, ...apiRef.current.getRowWithUpdatedValues(id, field), ...extras?.(), [field]: value};
    return (
        <Box ref={box} sx={{px: 1, width: '100%', height: '100%', display: 'flex', alignItems: 'center', lineHeight: 'normal'}}
             onKeyDown={keepKeys}>
            {column.editComponent({
                rowData,
                value,
                columnDef: column,
                onChange: newValue => apiRef.current.setEditCellValue({id, field, value: newValue}),
                onRowDataChange: newRow => onRowDataChange(rowData, newRow)
            })}
        </Box>
    );
};

// the tooltip lets clicks through: it covers the button of the next row
// tooltip: instead of the name of the action, e.g. why it can't be used
export const ActionButton = ({title, tooltip, icon: Icon, ...props}) => (
    <Tooltip title={tooltip ?? title} disableInteractive>
        <span>
            <IconButton size="small" aria-label={title} {...props}><Icon fontSize="small"/></IconButton>
        </span>
    </Tooltip>
);

// [{key, label, icon, color, disabled, onClick}] as buttons (the same actions make the menu of a row, RowMenu)
export const actionButtons = actions => actions.map(({key, label, ...action}) => <ActionButton key={key} title={label} {...action}/>);

export const columnWidth = column => {
    if (typeof column.width === 'number')
        return {width: column.width};
    if (column.field === 'id')
        return {width: 80};
    if (isDate(column))
        return {width: column.editable === 'never' ? 165 : 205};
    if (column.field === 'description')
        return {flex: 2, minWidth: 180};
    if (column.type === 'boolean')
        return {width: Math.max(90, 46 + 7.2 * column.title.length)};
    if (column.field === 'name' || column.field === 'username')
        return {flex: 1.5, minWidth: 150};
    // wide enough for its title and the sort arrow; minWidth of the definition: for its editor
    return {flex: column.flex ?? 1, minWidth: Math.max(column.minWidth ?? 110, 30 + 7.2 * column.title.length)};
};

const headerTitle = column => column.tooltip != null
    ? <Tooltip title={column.tooltip}><span>{column.title}</span></Tooltip> : column.title;

export default function SettingsGrid({title, tableKey, columns, data: loadedData, editable = {}, rowActions = NO_ACTIONS, toolbarActions = NO_ACTIONS,
                                         onRefresh, height, deleteText = 'Are you sure you want to delete this row?',
                                         paging = true, searchable = true, filterable = true, onMoveRow, isWarning,
                                         cellEditing = false}) {

    // a list in a dialog: the actions in a column
    const inColumn = tableKey == null;
    const [selectedId, setSelectedId] = useState(null);

    const theme = useTheme();
    const filterColor = useCheckColor();
    // the selected and the edited row: the dark theme needs more of the colour to stand out
    const selectedTint = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.28 : 0.2);
    const apiRef = useGridApiRef();
    const data = loadedData ?? NO_ROWS;
    const [saved] = useState(() => tableKey != null ? getTableState(tableKey) : {});
    const save = changes => tableKey != null && setTableState(tableKey, changes);

    const [search, setSearch] = useState(saved.searchText ?? '');
    const [appliedSearch, setAppliedSearch] = useState(saved.searchText ?? '');
    const [filtering, setFiltering] = useState(saved.filtering === true);
    const [filters, setFilterState] = useState(saved.filters ?? {});
    // the filters now: two of them may apply before the next render, the second one must not drop the first
    const filtersRef = useRef(filters);
    const setFilters = values => {
        filtersRef.current = values;
        setFilterState(values);
    };
    // {colId: index of the column, ord: 'asc' / 'desc'} or null: the order of data - by id, or the user's own in a dialog's list
    // (also the third click of a header: a saved null isn't the start)
    const [order, setOrder] = useState(() => saved.order !== undefined ? saved.order : inColumn ? null : orderByName(columns));
    const [page, setPage] = useState(saved.page ?? 0);
    // without pages: the most the free grid takes; it shows all the rows it gets (paginationMode server)
    const [pageSize, setPageSize] = useState(() => paging ? getTablePageSize(tableKey) : 100);

    // the row being added, edited or deleted: {id, type: 'add' / 'edit' / 'delete'}
    const [active, setActive] = useState(null);
    const [newRow, setNewRow] = useState(null);
    // values of the edited row changed by an editor that have no column (the grid keeps only those of its cells)
    const [otherValues, setOtherValues] = useState(null);
    const [working, setWorking] = useState(false);
    // the edited row for the grid; a closed one is left without taking its values over (the rows come from data)
    const [rowModesModel, setRowModesModel] = useState({});
    // cellEditing (a list): a click in a cell edits it, Enter, Tab or a click elsewhere puts the value into the list
    // (onRowUpdate), Escape leaves it. Add and Delete stay as they are: a new row is edited whole, with Save and Cancel
    // (the grid edits rows then)
    const [editedCell, setEditedCell] = useState(null);
    const cellMode = cellEditing && active?.type !== 'add';
    // values of a row set by the editor of a cell for columns that aren't edited then: they go with that cell
    const cellExtras = useRef({});

    // the edited row is gone (deleted by someone else, seen after Refresh), and its Save and Cancel with it
    useEffect(() => {
        if (active == null || active.type === 'add' || working || data.some(row => row.id === active.id))
            return;
        setRowModesModel({});
        setActive(null);
        setOtherValues(null);
    }, [data, active, working]);

    // the panel the list is in (MasterDetail) waits for the row
    const reportEdited = useContext(EditedRowContext);
    const isActive = active != null;
    useEffect(() => {
        if (!isActive || reportEdited == null)
            return;
        reportEdited(true);
        return () => reportEdited(false);
    }, [isActive, reportEdited]);

    const changePage = newPage => {
        setPage(newPage);
        save({page: newPage});
    };

    // search after a pause in typing
    useEffect(() => {
        if (search === appliedSearch)
            return;
        const timer = setTimeout(() => {
            setAppliedSearch(search);
            save({searchText: search});
            changePage(0);
        }, SEARCH_DELAY);
        return () => clearTimeout(timer);
    }, [search, appliedSearch]);

    const changeFilter = (field, value) => {
        const newFilters = {...filtersRef.current, [field]: value};
        setFilters(newFilters);
        save({filters: newFilters});
        changePage(0);
    };

    // off: the filters are cleared
    const toggleFiltering = () => {
        if (filtering) {
            setFilters({});
            save({filtering: false, filters: {}});
            changePage(0);
        } else
            save({filtering: true});
        setFiltering(!filtering);
    };

    const filtered = filtering && Object.values(filters).some(value => !isEmpty(value));

    const matching = useMemo(() => {
        const text = appliedSearch.trim().toLowerCase();
        const rows = data.filter(row => (text === '' || matchesSearch(columns, row, text))
            && (!filtering || columns.filter(hasFilter).every(column => matchesFilter(column, row, filters[column.field]))));
        const sorted = order != null ? columns[order.colId] : null;
        if (sorted != null)
            rows.sort((a, b) => order.ord === 'desc' ? compareRows(sorted, b, a) : compareRows(sorted, a, b));
        return rows;
    }, [data, columns, appliedSearch, filtering, filters, order]);

    // rows may have been removed since the page was shown: the last existing page
    const shownPage = Math.min(page, Math.max(0, Math.ceil(matching.length / pageSize) - 1));
    // the same objects while nothing changes: the grid applies a new one again, which undid a change of the page
    const paginationModel = useMemo(() => ({page: shownPage, pageSize}), [shownPage, pageSize]);
    const sortField = order != null ? columns[order.colId]?.field : null;
    const sortModel = useMemo(() => sortField != null ? [{field: sortField, sort: order.ord}] : [],
        [sortField, order?.ord]);
    const pageRows = paging ? matching.slice(shownPage * pageSize, (shownPage + 1) * pageSize) : [...matching];
    // the edited row stays shown also when the search, a filter or the sort would take it away
    if (active != null && active.type !== 'add' && !pageRows.some(row => row.id === active.id)) {
        const row = data.find(item => item.id === active.id);
        if (row != null)
            pageRows.unshift(row);
    }
    // a list with an order of its own gets the new row at its end
    const shownRows = newRow == null ? pageRows : paging ? [newRow, ...pageRows] : [...pageRows, newRow];
    const rows = otherValues != null && active != null
        ? shownRows.map(row => row.id === active.id ? {...row, ...otherValues} : row) : shownRows;

    const editableOnAdd = column => column.editable !== 'never' && column.editable !== 'onUpdate';
    const editableOnUpdate = column => column.editable !== 'never' && column.editable !== 'onAdd';
    // the first text field, focused when the row is edited
    const firstField = isEditable => columns.find(column => isEditable(column) && column.editComponent == null
        && column.lookup == null && column.type !== 'boolean')?.field;

    const open = (id, type, isEditable) => {
        setActive({id, type});
        if (isEditable != null)
            setRowModesModel({[id]: {mode: GridRowModes.Edit, fieldToFocus: firstField(isEditable)}});
    };

    const add = () => {
        if (editedCell != null && apiRef.current.getCellMode(editedCell.id, editedCell.field) === 'edit')
            apiRef.current.stopCellEditMode(editedCell);
        setEditedCell(null);
        const row = {id: NEW_ID};
        columns.forEach(column => {
            if (column.initialEditValue !== undefined)
                // a copy: an editor may change it
                row[column.field] = structuredClone(column.initialEditValue);
        });
        setNewRow(row);
        open(NEW_ID, 'add', editableOnAdd);
        if (paging)
            apiRef.current?.scrollToIndexes({rowIndex: 0});
        else
            // once the row is there
            setTimeout(() => apiRef.current?.getRowElement(NEW_ID)?.scrollIntoView({block: 'nearest'}));
    };

    // --- dragging a row onto another one (native drag and drop; the free grid has no reordering). Not while a row is
    // edited: its inputs need the mouse
    const draggable = onMoveRow != null && active == null && editedCell == null;
    const dragged = useRef(null);
    // the row under the mouse and the side where the dragged one would go: {id, side: 'top' / 'bottom'}
    const [drop, setDrop] = useState(null);
    const rowOfEvent = event => {
        const element = event.target.closest?.('.MuiDataGrid-row');
        return element != null && event.currentTarget.contains(element)
            ? rows.find(row => String(row.id) === element.dataset.id) : null;
    };
    const endDrag = () => {
        dragged.current = null;
        setDrop(null);
    };
    const dragEvents = onMoveRow == null ? {} : {
        onDragStart: event => {
            const row = rowOfEvent(event);
            if (row == null)
                return;
            dragged.current = row.id;
            event.dataTransfer.effectAllowed = 'move';
            // Firefox starts a drag only with some data set
            event.dataTransfer.setData('text/plain', '');
        },
        onDragOver: event => {
            const row = dragged.current != null ? rowOfEvent(event) : null;
            if (row == null || row.id === dragged.current) {
                setDrop(null);
                return;
            }
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            const side = rows.findIndex(item => item.id === dragged.current) > rows.indexOf(row) ? 'top' : 'bottom';
            if (drop?.id !== row.id || drop.side !== side)
                setDrop({id: row.id, side});
        },
        onDragLeave: event => !event.currentTarget.contains(event.relatedTarget) && setDrop(null),
        onDrop: event => {
            const row = dragged.current != null ? rowOfEvent(event) : null;
            if (row != null) {
                event.preventDefault();
                if (row.id !== dragged.current)
                    onMoveRow(dragged.current, row.id);
            }
            endDrag();
        },
        onDragEnd: endDrag
    };

    // an editor has changed more than its own value
    const changeRowData = (oldRow, newRow) => Object.keys(newRow).filter(key => newRow[key] !== oldRow[key]).forEach(key => {
        if (cellMode && editedCell != null) {
            if (key === editedCell.field)
                apiRef.current.setEditCellValue({id: editedCell.id, field: key, value: newRow[key]});
            else
                cellExtras.current[editedCell.id] = {...cellExtras.current[editedCell.id], [key]: newRow[key]};
            return;
        }
        // a column that isn't edited has no editor whose value could be set
        if (columns.some(column => column.field === key && (active.type === 'add' ? editableOnAdd : editableOnUpdate)(column)))
            apiRef.current.setEditCellValue({id: active.id, field: key, value: newRow[key]});
        else
            setOtherValues(current => ({...current, [key]: newRow[key]}));
    });

    const close = () => {
        setRowModesModel(active?.type === 'edit'
            ? {[active.id]: {mode: GridRowModes.View, ignoreModifications: true}} : {});
        setActive(null);
        setNewRow(null);
        setOtherValues(null);
    };

    // runs the action of the row; refused (the tab has shown why): the row stays as it is
    const run = async (action, closing = true) => {
        if (working)
            return;
        setWorking(true);
        try {
            await action();
            if (closing)
                close();
        } catch (error) {
            if (error != null)
                console.error(error);
        } finally {
            setWorking(false);
        }
    };

    const confirm = () => run(() => {
        // the cell shows what is wrong
        if (active.type !== 'delete' && columns.some(column => !validity(column,
            apiRef.current.getRowWithUpdatedValues(active.id, column.field)).isValid))
            return Promise.reject();
        if (active.type === 'delete')
            return editable.onRowDelete(data.find(row => row.id === active.id));
        const values = {...apiRef.current.getRowWithUpdatedValues(active.id, firstField(() => true))};
        if (active.type === 'add') {
            delete values.id;
            return editable.onRowAdd(values);
        }
        return editable.onRowUpdate(values, data.find(row => row.id === active.id));
    });

    const sameValues = (a, b) => columns.every(column => JSON.stringify(a[column.field]) === JSON.stringify(b[column.field]))
        && Object.keys(b).every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]));

    // the cell mode: the value of an edited cell goes into the list; refused (the list has said why): the cell stays edited
    const processRowUpdate = async (updated, old) => {
        const row = {...updated, ...cellExtras.current[updated.id]};
        delete cellExtras.current[updated.id];
        const original = data.find(item => item.id === row.id) ?? old;
        if (sameValues(original, row))
            return original;
        await editable.onRowUpdate(row, original);
        return row;
    };

    const isCellEditable = params => {
        const column = columns.find(item => item.field === params.field);
        if (!cellMode || column == null || working || params.id === NEW_ID)
            return false;
        return active == null && editable.onRowUpdate != null && editableOnUpdate(column);
    };

    // a boolean cell changes with one click, without its editor
    const toggle = params => {
        const row = {...params.row, [params.field]: params.row[params.field] !== true};
        run(() => editable.onRowUpdate(row, data.find(item => item.id === params.id)), false);
    };

    // also a size chosen in another table (the bucket data has 100): without it the grid hides the choice
    const pageSizes = [...new Set([...getPageSizeOptions(), pageSize])].sort((a, b) => a - b);

    const deleting = active?.type === 'delete' ? active.id : null;

    const gridColumns = columns.map((column, index) => ({
        field: column.field,
        headerName: column.title,
        ...columnWidth(column),
        sortable: column.sorting !== false,
        editable: active?.type === 'add' ? editableOnAdd(column) : editableOnUpdate(column),
        // a wrong value isn't put into the list: its cell stays edited (and shows why)
        ...(cellMode && column.validate != null && {
            preProcessEditCellProps: ({props, row}) => ({...props, error: !validity(column, {...row, [column.field]: props.value}).isValid})
        }),
        // the question of a deleted row takes the place of its values
        colSpan: (value, row) => index === 0 && row.id === deleting ? columns.length : 1,
        renderHeader: () => filtering
            ? <FilterHeader column={column} title={headerTitle(column)} value={filters[column.field]}
                            onChange={value => changeFilter(column.field, value)}/>
            : <span className="MuiDataGrid-columnHeaderTitle">{headerTitle(column)}</span>,
        renderCell: ({row: shownRow}) => {
            if (shownRow.id === deleting)
                return index === 0 ? deleteText : null;
            // a value without an editor, set by the editor of another column
            const isSet = shownRow.id === active?.id && otherValues?.[column.field] !== undefined;
            if (shownRow.id === NEW_ID && !isSet)
                return null;
            const row = isSet ? {...shownRow, ...otherValues} : shownRow;
            if (column.render != null)
                return column.render(row);
            return column.type === 'boolean' ? <BooleanCell value={row[column.field]}/> : cellText(column, row);
        },
        renderEditCell: params => column.editComponent != null
            ? <CustomEditCell {...params} column={column} onRowDataChange={changeRowData}
                              extras={() => cellExtras.current[params.id]}/>
            : column.lookup != null
                ? <LookupEditCell {...params} column={column} cellMode={cellMode}/>
                : column.type === 'boolean'
                    ? <BooleanEditCell {...params} title={column.title}/>
                    : column.type === 'numeric' ? <NumberEditCell {...params} column={column}/>
                    : column.type === 'datetime' ? <DateTimeEditCell {...params} column={column}/>
                    : <TextEditCell {...params} column={column}/>
    }));

    const confirmButtons = <>
        <ActionButton title="Save" icon={Check} disabled={working} onClick={confirm}/>
        <ActionButton title="Cancel" icon={Close} disabled={working} onClick={close}/>
    </>;

    const ownActions = (row, afterEdit) => rowActions.filter(action => (action.afterEdit === true) === afterEdit)
        .map(({title: label, icon, onClick}) => ({key: label, label, icon, disabled: active != null, onClick: event => onClick(row, event)}));
    const actionsOf = row => [
        ...ownActions(row, false),
        editable.onRowUpdate != null && !cellEditing && {key: 'edit', label: 'Edit', icon: Edit, disabled: active != null,
            onClick: () => open(row.id, 'edit', editableOnUpdate)},
        ...ownActions(row, true),
        editable.onRowDelete != null && {key: 'delete', label: 'Delete', icon: DeleteOutline,
            disabled: active != null || editable.isDeletable?.(row) === false, onClick: () => open(row.id, 'delete')}
    ].filter(Boolean);

    // not while a row is edited: its actions are Save and Cancel, the others have none then
    const rowMenu = useRowMenu((id, field) => {
        const row = inColumn || active != null ? null : rows.find(item => String(item.id) === id);
        if (row == null)
            return null;
        const column = columns.find(item => item.field === field);
        // a value drawn by the column itself is no text to copy (an icon, the number of chosen items)
        const copy = column == null || column.render != null ? null : {title: column.title, text: cellText(column, row)};
        if (copy == null && actionsOf(row).length === 0)
            return null;
        setSelectedId(row.id);
        return {row, copy};
    });

    // the selected row, if it is on the page
    const selectedRow = !inColumn && active == null ? rows.find(row => row.id === selectedId) : undefined;

    const cellActions = row => {
        if (inColumn)
            return active?.id === row.id ? confirmButtons : actionButtons(actionsOf(row));
        return active?.id === row.id ? <div className="row-confirm">{confirmButtons}</div> : null;
    };

    // a list that is only shown has none
    const hasActions = rowActions.length > 0 || Object.values(editable).some(action => action != null);

    const actionsColumn = {
        field: ACTIONS,
        headerName: 'Actions',
        ...(!inColumn && {minWidth: 1, maxWidth: 1}),
        width: !inColumn ? 1 : 24 + 30 * Math.max(2, rowActions.length + (editable.onRowUpdate != null && !cellEditing ? 1 : 0)
            + (editable.onRowDelete != null ? 1 : 0)),
        sortable: false,
        renderHeader: () => !inColumn ? null : <span className="MuiDataGrid-columnHeaderTitle">Actions</span>,
        renderCell: ({row}) => cellActions(row)
    };

    return (
        <Box sx={{height, display: 'flex', flexDirection: 'column'}}>
            <Box sx={{display: 'flex', alignItems: 'center', gap: 1, height: TABLE_TOOLBAR_HEIGHT, flexShrink: 0, pl: 3, pr: 1, ...TOOLBAR_ICONS,
                backgroundColor: getTableToolbarBackgroundColor(theme)}}>
                {title !== '' && <Typography variant="h6" noWrap sx={{mr: 1}}>{title}</Typography>}
                {selectedRow != null && actionButtons(actionsOf(selectedRow))}
                <Box sx={{flexGrow: 1}}/>
                {searchable && <TextField size="small" variant="standard" placeholder="Search" value={search}
                           onChange={event => setSearch(event.target.value)}
                           // without a title (a list in a tab) it is the first
                           sx={{width: 250, order: title === '' ? -1 : undefined}}
                           inputProps={{'aria-label': 'Search'}}
                           InputProps={{
                               startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" sx={{color: 'text.secondary'}}/></InputAdornment>,
                               endAdornment: <InputAdornment position="end">
                                   <ActionButton title="Clear Search" icon={Close} disabled={search === ''}
                                                 onClick={() => setSearch('')}/>
                               </InputAdornment>
                           }}/>}
                {editable.onRowAdd != null &&
                    <Tooltip title="Add">
                        <span><IconButton aria-label="Add" disabled={active != null || loadedData == null} onClick={add}><AddBox/></IconButton></span>
                    </Tooltip>}
                {onRefresh != null &&
                    <Tooltip title="Refresh">
                        <IconButton aria-label="Refresh" onClick={onRefresh}><Refresh/></IconButton>
                    </Tooltip>}
                {toolbarActions.map(({title, icon: Icon, onClick, disabled}) =>
                    <Tooltip key={title} title={title}>
                        {/* a list: its rows are known by their positions, which have to stay while one is edited */}
                        <span><IconButton aria-label={title} disabled={disabled === true || (!paging && active != null)} onClick={onClick}><Icon/></IconButton></span>
                    </Tooltip>)}
                {filterable && <Tooltip title="Enable/disable filter">
                    <IconButton aria-label="Enable/disable filter" onClick={toggleFiltering}>
                        <FilterList color={filtered ? filterColor : undefined}/>
                    </IconButton>
                </Tooltip>}
            </Box>
            <Box sx={{flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}} {...dragEvents}>
            <DataGrid
                {...GRID_SCROLLBARS.props}
                apiRef={apiRef}
                rows={rows}
                columns={inColumn && !hasActions ? gridColumns : [...gridColumns, actionsColumn]}
                density="compact"
                columnHeaderHeight={filtering ? 100 : 56}
                {...(cellMode ? {
                    editMode: 'cell',
                    isCellEditable,
                    processRowUpdate,
                    onProcessRowUpdateError: () => undefined,
                    onCellEditStart: ({id, field}) => setEditedCell({id, field}),
                    onCellEditStop: (params, event) => {
                        // a click in a list or dialog of the editor (outside the table) isn't the end of the editing
                        const popup = event?.target?.closest?.('.MuiPopover-root, .MuiPopper-root, .MuiDialog-root');
                        const grid = apiRef.current.rootElementRef?.current;
                        if (params.reason === 'cellFocusOut' && popup != null && !popup.contains(grid)) {
                            event.defaultMuiPrevented = true;
                            return;
                        }
                        // only the cell: the dialog the table is in stays open
                        if (params.reason === 'escapeKeyDown')
                            event?.stopPropagation?.();
                        setEditedCell(null);
                    },
                    onCellClick: (params, event) => {
                        if (!isCellEditable(params) || params.cellMode === 'edit' || event.target.closest?.('button'))
                            return;
                        const column = columns.find(item => item.field === params.field);
                        if (column.type === 'boolean' && column.lookup == null && column.editComponent == null)
                            toggle(params);
                        else {
                            // the grid tells onCellEditStart only of its own starts (keys, double click)
                            setEditedCell({id: params.id, field: params.field});
                            apiRef.current.startCellEditMode({id: params.id, field: params.field});
                        }
                    }
                } : {
                    editMode: 'row',
                    rowModesModel,
                    // the row is edited until Save or Cancel, not until a click elsewhere; Enter saves, Escape cancels
                    onRowModesModelChange: () => undefined,
                    onRowEditStart: (params, event) => event.defaultMuiPrevented = true,
                    onRowEditStop: (params, event) => {
                        event.defaultMuiPrevented = true;
                        if (params.reason === 'enterKeyDown')
                            confirm();
                        else if (params.reason === 'escapeKeyDown') {
                            // only the row: the dialog the table is in stays open
                            event.stopPropagation();
                            if (!working)
                                close();
                        }
                        // Tab in the last cell: on to Save
                        else if (params.reason === 'tabKeyDown')
                            apiRef.current.getRowElement(params.id)?.querySelector('button[aria-label="Save"]')?.focus();
                    }
                })}
                onRowClick={({id}) => !inColumn && active == null && setSelectedId(id)}
                onCellKeyDown={({id}, event) => {
                    // not the keys of a button or a dialog in the cell
                    if (inColumn || active != null || event.target !== event.currentTarget
                        || (event.key !== ' ' && event.key !== 'Escape'))
                        return;
                    event.preventDefault();
                    setSelectedId(event.key === ' ' ? id : null);
                }}
                // a double click selects the text of a cell, ready to copy
                onCellDoubleClick={(params, event) => params.field !== ACTIONS && selectCellText(event)}
                paginationMode="server"
                rowCount={matching.length}
                paginationModel={paginationModel}
                onPaginationModelChange={model => {
                    if (model.pageSize !== pageSize) {
                        setPageSize(model.pageSize);
                        setTablePageSize(tableKey, model.pageSize);
                    }
                    if (model.page !== shownPage)
                        changePage(model.page);
                }}
                pageSizeOptions={pageSizes}
                hideFooter={!paging}
                slotProps={{
                    basePagination: {material: {showFirstButton: true, showLastButton: true}},
                    row: {draggable, ...rowMenu.rowProps}
                }}
                sortingMode="server"
                sortModel={sortModel}
                onSortModelChange={([sorted]) => {
                    const newOrder = sorted != null
                        ? {colId: columns.findIndex(column => column.field === sorted.field), ord: sorted.sort} : null;
                    setOrder(newOrder);
                    save({order: newOrder});
                    changePage(0);
                }}
                // a page has at most 100 rows and a list is short; an edited row keeps its editors when the table is scrolled
                disableVirtualization
                disableColumnFilter
                disableColumnMenu
                disableRowSelectionOnClick
                localeText={{noRowsLabel: 'No records to display'}}
                getRowClassName={params => [
                    params.indexRelativeToCurrentPage % 2 === 1 ? 'row-odd' : 'row-even',
                    params.id === active?.id ? 'row-active' : '',
                    params.id === selectedRow?.id ? 'row-selected' : '',
                    params.id === drop?.id ? `row-drop-${drop.side}` : '',
                    isWarning?.(params.row) === true ? 'row-warning' : ''
                ].join(' ')}
                sx={{
                    ...TABLE_ICONS,
                    flexGrow: 1,
                    minHeight: 0,
                    border: 0,
                    borderRadius: 0,
                    colorScheme: theme.palette.mode,
                    '--DataGrid-containerBackground': getTableHeaderBackgroundColor(theme),
                    '& .MuiDataGrid-columnHeader': {backgroundColor: getTableHeaderBackgroundColor(theme)},
                    '& .MuiDataGrid-columnHeaderTitleContainerContent': {flex: 1, minWidth: 0},
                    '& .row-odd': {backgroundColor: rowColor(theme, 0.04)},
                    '& .row-even': {backgroundColor: rowColor(theme, 0.02)},
                    '& .row-odd:hover, & .row-even:hover': {backgroundColor: rowColor(theme, 0.08)},
                    // the edited (added, deleted) row keeps the colour of the selected one
                    '& .row-selected, & .row-active': {
                        backgroundImage: `linear-gradient(${selectedTint}, ${selectedTint})`,
                        boxShadow: `inset 3px 0 0 ${theme.palette.primary.main}`
                    },
                    '& .MuiDataGrid-row[draggable="true"]': {cursor: 'grab'},
                    // a line where the dragged row would go, over its cells
                    '& .row-drop-top, & .row-drop-bottom': {position: 'relative'},
                    '& .row-drop-top::after, & .row-drop-bottom::after': {
                        content: '""', position: 'absolute', left: 0, right: 0, height: '2px', zIndex: 2,
                        backgroundColor: theme.palette.primary.main, pointerEvents: 'none'
                    },
                    '& .row-drop-top::after': {top: 0},
                    '& .row-drop-bottom::after': {bottom: 0},
                    '& .row-warning:not(.row-active)': {
                        backgroundImage: `linear-gradient(${alpha(theme.palette.warning.main, 0.15)}, ${alpha(theme.palette.warning.main, 0.15)})`
                    },
                    // the actions stay at the right edge when the columns don't fit (the free grid can't pin columns)
                    [`& [data-field="${ACTIONS}"]`]: {position: 'sticky', right: 0, zIndex: 1},
                    // the grid paints the cells of an edited row itself
                    '& .row-active .MuiDataGrid-cell': {backgroundColor: 'transparent', boxShadow: 'none'},
                    '& .MuiDataGrid-cell--editing .MuiSelect-select': {fontSize: theme.typography.body2.fontSize},
                    // the colour of the row, so that the cells scrolled under the actions don't show through
                    [`& .MuiDataGrid-row .MuiDataGrid-cell[data-field="${ACTIONS}"]`]: {
                        backgroundColor: 'inherit', backgroundImage: 'inherit'
                    },
                    ...(!inColumn && CONFIRM_OVER_ROW),
                    ...GRID_SCROLLBARS.sx,
                    ...NO_CLICK_FRAME
                }}
            />
            </Box>
            {rowMenu.target != null &&
                <RowMenu {...rowMenu.menuProps} actions={actionsOf(rowMenu.target.row)} copy={rowMenu.target.copy}/>}
        </Box>
    );
}
