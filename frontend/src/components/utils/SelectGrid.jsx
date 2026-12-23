import React, {useEffect, useMemo, useState} from 'react';
import {DataGrid} from '@mui/x-data-grid';
import {Box, Checkbox, InputAdornment, Radio, TextField, Tooltip, Typography, useTheme} from '@mui/material';
import {alpha} from '@mui/material/styles';
import Close from '@mui/icons-material/Close';
import SearchIcon from '@mui/icons-material/Search';
import {
    ActionButton,
    BooleanCell,
    cellText,
    columnWidth,
    compareRows,
    isNameColumn,
    matchesSearch,
    rowColor,
    SEARCH_DELAY,
    useCheckColor
} from './SettingsGrid';
import {
    getPageSizeOptionsOnDialog,
    getTableHeaderBackgroundColor,
    getTableToolbarBackgroundColor, GRID_SCROLLBARS, NO_CLICK_FRAME, TABLE_ICONS, TABLE_TOOLBAR_HEIGHT, TOOLBAR_ICONS
} from '../../utils/TableHelper';
import {getLastPageSizeOnDialog, setLastPageSizeOnDialog} from '../../utils/ConfigurationStorage';
import HelpTip from './HelpTip';
import RowMenu, {useRowMenu} from './RowMenu';

// The table of the select dialog (SelectSingleDialog) and of the lists of MasterDetail in MUI X
// DataGrid: the rows are only chosen.
// The columns are the definitions of the settings tables (see SettingsGrid).
// selectedIds: the chosen ids; multiple: checkboxes, the one in the header takes all the rows found, also of the other
// pages; otherwise a radio button, and a click anywhere in the row chooses it. onSelect(ids, checked): the ids the user
// has ticked or unticked; a single choice gives checked = false for a click on the chosen row.
//
// For MasterDetail: selectable = false: no boxes, the rows are only shown; onActivate(id): a click, Space or the arrows
// make a row the current one (activeId); rowActions(row): the menu of the right mouse button; firstIds: the rows that
// stay over the others; fullPages: 100 rows a page (the most of the free grid), without the bar when they fit on one;
// title: may be left out; titleHelp: what the list is for (a question mark next to the title); toolbar: more controls of the bar; searchBelow: the search in a line of its own; searchColumns: also what isn't shown;
// initialSearch, onSearch: the search kept by the owner.

const SELECTION = '__selection';

// the class of a link in a row that is seen only when the mouse or the focus is in the row
export const OPEN_LINK = 'open-link';

const FULL_PAGE = 100;
const NO_IDS = [];

export default function SelectGrid({title, columns, data, selectedIds = NO_IDS, multiple = false, onSelect, height = '70vh',
                                       selectable = true, activeId, onActivate, rowActions, firstIds = NO_IDS,
                                       fullPages = false, titleHelp, toolbar, searchBelow = false, searchColumns, initialSearch = '',
                                       onSearch, emptyText = 'No records to display'}) {

    const theme = useTheme();
    const color = useCheckColor();
    const [search, setSearch] = useState(initialSearch);
    const [appliedSearch, setAppliedSearch] = useState(initialSearch);
    // {field, sort: 'asc' / 'desc'}: by the name at first; null (the third click of a header): the order of data
    const [order, setOrder] = useState(() => {
        const name = columns.find(isNameColumn);
        return name != null ? {field: name.field, sort: 'asc'} : null;
    });
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(() => fullPages ? FULL_PAGE : getLastPageSizeOnDialog());

    useEffect(() => {
        if (search === appliedSearch)
            return;
        const timer = setTimeout(() => {
            setAppliedSearch(search);
            onSearch?.(search);
            setPage(0);
        }, SEARCH_DELAY);
        return () => clearTimeout(timer);
    }, [search, appliedSearch]);

    // a column may have no field of its own (the icon of a user)
    const fieldOf = (column, index) => column.field || `__column${index}`;

    // the dialogs give new column definitions with every render: the rows are found again only when something changes
    const matching = useMemo(() => {
        const text = appliedSearch.trim().toLowerCase();
        const rows = data.filter(row => text === '' || matchesSearch(searchColumns ?? columns, row, text));
        const sorted = order != null ? columns.find((column, index) => fieldOf(column, index) === order.field) : null;
        if (sorted != null)
            rows.sort((a, b) => order.sort === 'desc' ? compareRows(sorted, b, a) : compareRows(sorted, a, b));
        if (firstIds.length > 0) {
            const first = new Set(firstIds);
            rows.sort((a, b) => first.has(b.id) - first.has(a.id));
        }
        return rows;
    }, [data, appliedSearch, order, firstIds]);

    const shownPage = Math.min(page, Math.max(0, Math.ceil(matching.length / pageSize) - 1));
    const paginationModel = useMemo(() => ({page: shownPage, pageSize}), [shownPage, pageSize]);
    const sortModel = useMemo(() => order != null ? [order] : [], [order]);
    const pageSizes = fullPages ? [FULL_PAGE]
        : [...new Set([...getPageSizeOptionsOnDialog(), pageSize])].sort((a, b) => a - b);
    const pageRows = matching.slice(shownPage * pageSize, (shownPage + 1) * pageSize);

    const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
    const selectedFound = multiple ? matching.filter(row => selected.has(row.id)).length : 0;
    const allFound = matching.length > 0 && selectedFound === matching.length;

    const selectionColumn = {
        field: SELECTION,
        headerName: '',
        width: 50,
        sortable: false,
        resizable: false,
        align: 'center',
        headerAlign: 'center',
        renderHeader: () => multiple
            ? <Checkbox size="small" color={color} checked={allFound} indeterminate={selectedFound > 0 && !allFound}
                        disabled={matching.length === 0} inputProps={{'aria-label': 'Select all rows'}}
                        onChange={() => onSelect(matching.map(row => row.id), !allFound)}/>
            : null,
        renderCell: ({row}) => multiple
            ? <Checkbox size="small" color={color} checked={selected.has(row.id)} inputProps={{'aria-label': 'Select row'}}
                        onChange={event => onSelect([row.id], event.target.checked)}/>
            // the click goes on to the row
            : <Radio size="small" color={color} checked={selected.has(row.id)} onChange={() => undefined}
                     inputProps={{'aria-label': 'Select row'}}/>
    };

    const gridColumns = columns.map((column, index) => ({
        field: fieldOf(column, index),
        headerName: column.title ?? '',
        // an icon
        ...(column.searchable === false && column.sorting === false ? {width: column.width ?? 70} : columnWidth(column)),
        sortable: column.sorting !== false,
        renderCell: ({row}) => {
            const value = column.render != null ? column.render(row)
                : column.type === 'boolean' ? <BooleanCell value={row[column.field]}/> : cellText(column, row);
            // muted(row): why the value is less important (an item not used anywhere), or null
            const why = column.muted?.(row);
            const content = why == null ? value
                : <Tooltip title={why} placement="bottom-start" describeChild>
                    <Box component="span" sx={{color: 'text.secondary', fontStyle: 'italic'}}>{value}</Box>
                </Tooltip>;
            // info(row): shown after the value in brackets, not searched nor copied
            return column.info == null ? content
                : <>{content}<Box component="span" sx={{color: 'text.secondary', ml: 1}}>({column.info(row)})</Box></>;
        }
    }));

    const rowMenu = useRowMenu((id, field) => {
        const row = rowActions != null ? pageRows.find(item => String(item.id) === id) : null;
        if (row == null)
            return null;
        const column = columns.find((item, index) => fieldOf(item, index) === field);
        return {row, copy: column == null || column.render != null ? null : {title: column.title, text: cellText(column, row)}};
    });

    // the current row as the selected one in the other tables (SettingsGrid)
    const activeTint = alpha(theme.palette.primary.main, theme.palette.mode === 'dark' ? 0.28 : 0.2);

    const searchField = (
        <TextField size="small" variant="standard" placeholder="Search" value={search}
                   onChange={event => setSearch(event.target.value)} sx={searchBelow ? {flexGrow: 1} : {width: 250}}
                   inputProps={{'aria-label': 'Search'}}
                   InputProps={{
                       startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" sx={{color: 'text.secondary'}}/></InputAdornment>,
                       endAdornment: <InputAdornment position="end">
                           <ActionButton title="Clear Search" icon={Close} disabled={search === ''}
                                         onClick={() => setSearch('')}/>
                       </InputAdornment>
                   }}/>
    );
    const bar = {display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0, pl: 3, pr: 1, ...TOOLBAR_ICONS,
        backgroundColor: getTableToolbarBackgroundColor(theme)};

    return (
        <Box sx={{height, minHeight: 0, display: 'flex', flexDirection: 'column'}}>
            <Box sx={{...bar, height: TABLE_TOOLBAR_HEIGHT}}>
                {title != null && <>
                    <Typography variant="h6" noWrap>{title}</Typography>
                    {titleHelp != null && <HelpTip label={`About ${title}`} text={titleHelp}/>}
                    <Box sx={{flexGrow: 1}}/>
                </>}
                {!searchBelow && searchField}
                {toolbar}
            </Box>
            {/* as high as the tabs next to it */}
            {searchBelow && <Box sx={{...bar, pr: 2, height: 49}}>{searchField}</Box>}
            <DataGrid
                {...GRID_SCROLLBARS.props}
                rows={pageRows}
                columns={selectable ? [selectionColumn, ...gridColumns] : gridColumns}
                density="compact"
                onRowClick={({row}) => {
                    if (!selectable)
                        onActivate?.(row.id);
                    else if (!multiple)
                        onSelect([row.id], !selected.has(row.id));
                }}
                // the grid takes the keys of its cells: Space chooses the row, wherever the focus is in it
                onCellKeyDown={({row}, event) => {
                    const step = {ArrowUp: -1, ArrowDown: 1}[event.key];
                    if (onActivate != null && step != null) {
                        const next = pageRows[pageRows.findIndex(item => item.id === row.id) + step];
                        if (next != null)
                            onActivate(next.id);
                        return;
                    }
                    if (event.key !== ' ')
                        return;
                    event.defaultMuiPrevented = true;
                    event.preventDefault();
                    if (selectable)
                        onSelect([row.id], !selected.has(row.id));
                    else
                        onActivate?.(row.id);
                }}
                paginationMode="server"
                rowCount={matching.length}
                paginationModel={paginationModel}
                onPaginationModelChange={model => {
                    if (model.pageSize !== pageSize) {
                        setPageSize(model.pageSize);
                        setLastPageSizeOnDialog(model.pageSize);
                    }
                    setPage(model.page);
                }}
                pageSizeOptions={pageSizes}
                hideFooter={fullPages && matching.length <= FULL_PAGE}
                slotProps={{
                    basePagination: {material: {showFirstButton: !fullPages, showLastButton: !fullPages}},
                    row: rowMenu.rowProps
                }}
                sortingMode="server"
                sortModel={sortModel}
                onSortModelChange={([sorted]) => {
                    setOrder(sorted ?? null);
                    setPage(0);
                }}
                disableVirtualization
                disableColumnFilter
                disableColumnMenu
                disableRowSelectionOnClick
                localeText={{noRowsLabel: emptyText}}
                getRowClassName={params => (params.indexRelativeToCurrentPage % 2 === 1 ? 'row-odd' : 'row-even')
                    + (activeId != null && params.id === activeId ? ' row-selected' : '')}
                sx={{
                    ...TABLE_ICONS,
                    ...GRID_SCROLLBARS.sx,
                    ...NO_CLICK_FRAME,
                    flexGrow: 1,
                    minHeight: 0,
                    border: 0,
                    borderRadius: 0,
                    colorScheme: theme.palette.mode,
                    '--DataGrid-containerBackground': getTableHeaderBackgroundColor(theme),
                    '& .MuiDataGrid-columnHeader': {backgroundColor: getTableHeaderBackgroundColor(theme)},
                    '& .row-odd': {backgroundColor: rowColor(theme, 0.04)},
                    '& .row-even': {backgroundColor: rowColor(theme, 0.02)},
                    '& .row-odd:hover, & .row-even:hover': {backgroundColor: rowColor(theme, 0.08)},
                    '& .row-selected': {
                        backgroundImage: `linear-gradient(${activeTint}, ${activeTint})`,
                        boxShadow: `inset 3px 0 0 ${theme.palette.primary.main}`
                    },
                    '@media (hover: hover)': {
                        [`& .MuiDataGrid-row:not(:hover, :focus-within) .${OPEN_LINK}`]: {opacity: 0}
                    },
                    // the box is as wide as the cell
                    [`& [data-field="${SELECTION}"]`]: {padding: 0},
                    '& .MuiDataGrid-row': {cursor: (selectable ? !multiple : onActivate != null) ? 'pointer' : undefined}
                }}
            />
            {rowActions != null && rowMenu.target != null &&
                <RowMenu {...rowMenu.menuProps} actions={rowActions(rowMenu.target.row)} copy={rowMenu.target.copy}/>}
        </Box>
    );
}
