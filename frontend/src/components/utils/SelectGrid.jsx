import React, {useEffect, useMemo, useState} from 'react';
import {DataGrid} from '@mui/x-data-grid';
import {Box, Checkbox, InputAdornment, Radio, TextField, Typography, useTheme} from '@mui/material';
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
    getTableToolbarBackgroundColor, GRID_SCROLLBARS, NO_CLICK_FRAME, TABLE_ICONS, TABLE_TOOLBAR_HEIGHT
} from '../../utils/TableHelper';
import {getLastPageSizeOnDialog, setLastPageSizeOnDialog} from '../../utils/ConfigurationStorage';

// The table of the select dialogs (SelectMultiDialog, SelectSingleDialog) in MUI X DataGrid: the rows are only chosen.
// The columns are the definitions of the settings tables (see SettingsGrid).
// selectedIds: the chosen ids; multiple: checkboxes, the one in the header takes all the rows found, also of the other
// pages; otherwise a radio button, and a click anywhere in the row chooses it. onSelect(ids, checked): the ids the user
// has ticked or unticked; a single choice gives checked = false for a click on the chosen row.

const SELECTION = '__selection';

export default function SelectGrid({title, columns, data, selectedIds, multiple = false, onSelect}) {

    const theme = useTheme();
    const color = useCheckColor();
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    // {field, sort: 'asc' / 'desc'}: by the name at first; null (the third click of a header): the order of data
    const [order, setOrder] = useState(() => {
        const name = columns.find(isNameColumn);
        return name != null ? {field: name.field, sort: 'asc'} : null;
    });
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(getLastPageSizeOnDialog);

    useEffect(() => {
        if (search === appliedSearch)
            return;
        const timer = setTimeout(() => {
            setAppliedSearch(search);
            setPage(0);
        }, SEARCH_DELAY);
        return () => clearTimeout(timer);
    }, [search, appliedSearch]);

    // a column may have no field of its own (the icon of a user)
    const fieldOf = (column, index) => column.field || `__column${index}`;

    // the dialogs give new column definitions with every render: the rows are found again only when something changes
    const matching = useMemo(() => {
        const text = appliedSearch.trim().toLowerCase();
        const rows = data.filter(row => text === '' || matchesSearch(columns, row, text));
        const sorted = order != null ? columns.find((column, index) => fieldOf(column, index) === order.field) : null;
        if (sorted != null)
            rows.sort((a, b) => order.sort === 'desc' ? compareRows(sorted, b, a) : compareRows(sorted, a, b));
        return rows;
    }, [data, appliedSearch, order]);

    const shownPage = Math.min(page, Math.max(0, Math.ceil(matching.length / pageSize) - 1));
    const paginationModel = useMemo(() => ({page: shownPage, pageSize}), [shownPage, pageSize]);
    const sortModel = useMemo(() => order != null ? [order] : [], [order]);
    const pageSizes = [...new Set([...getPageSizeOptionsOnDialog(), pageSize])].sort((a, b) => a - b);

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
        ...(column.searchable === false && column.sorting === false ? {width: 70} : columnWidth(column)),
        sortable: column.sorting !== false,
        renderCell: ({row}) => column.render != null ? column.render(row)
            : column.type === 'boolean' ? <BooleanCell value={row[column.field]}/> : cellText(column, row)
    }));

    return (
        <Box sx={{height: '70vh', display: 'flex', flexDirection: 'column'}}>
            <Box sx={{display: 'flex', alignItems: 'center', gap: 1, height: TABLE_TOOLBAR_HEIGHT, flexShrink: 0, pl: 3, pr: 1,
                backgroundColor: getTableToolbarBackgroundColor(theme)}}>
                <Typography variant="h6" noWrap>{title}</Typography>
                <Box sx={{flexGrow: 1}}/>
                <TextField size="small" variant="standard" placeholder="Search" value={search}
                           onChange={event => setSearch(event.target.value)} sx={{width: 250}}
                           inputProps={{'aria-label': 'Search'}}
                           InputProps={{
                               startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" sx={{color: 'text.secondary'}}/></InputAdornment>,
                               endAdornment: <InputAdornment position="end">
                                   <ActionButton title="Clear Search" icon={Close} disabled={search === ''}
                                                 onClick={() => setSearch('')}/>
                               </InputAdornment>
                           }}/>
            </Box>
            <DataGrid
                {...GRID_SCROLLBARS.props}
                rows={matching.slice(shownPage * pageSize, (shownPage + 1) * pageSize)}
                columns={[selectionColumn, ...gridColumns]}
                density="compact"
                onRowClick={multiple ? undefined : ({row}) => onSelect([row.id], !selected.has(row.id))}
                // the grid takes the keys of its cells: Space chooses the row, wherever the focus is in it
                onCellKeyDown={({row}, event) => {
                    if (event.key !== ' ')
                        return;
                    event.defaultMuiPrevented = true;
                    event.preventDefault();
                    onSelect([row.id], !selected.has(row.id));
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
                slotProps={{basePagination: {material: {showFirstButton: true, showLastButton: true}}}}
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
                localeText={{noRowsLabel: 'No records to display'}}
                getRowClassName={params => params.indexRelativeToCurrentPage % 2 === 1 ? 'row-odd' : 'row-even'}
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
                    // the box is as wide as the cell
                    [`& [data-field="${SELECTION}"]`]: {padding: 0},
                    '& .MuiDataGrid-row': {cursor: multiple ? undefined : 'pointer'}
                }}
            />
        </Box>
    );
}
