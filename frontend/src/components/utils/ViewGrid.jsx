import React, {useState} from 'react';
import {DataGrid} from '@mui/x-data-grid';
import {Box, useTheme} from '@mui/material';
import {BooleanCell, cellText, columnWidth, compareRows, rowColor} from './SettingsGrid';
import {getTableHeaderBackgroundColor, GRID_SCROLLBARS, NO_CLICK_FRAME, TABLE_ICONS} from '../../utils/TableHelper';
import {selectCellText} from '../../utils/TableCellSelect';

// A table that only shows its rows (the details and the history of a data row, the runs of a job...) in MUI X DataGrid: as high as its rows,
// up to maxHeight. The columns are the definitions of the settings tables (see SettingsGrid); rowId: the field with the
// id of a row; align: of a column; separated: a column with a line before it. sortBy: the field the rows are sorted by at
// first; wrap: long texts take more lines instead of being cut. More than 100 rows (the most the free grid shows at once) get pages.

const PAGE_SIZE = 100;

export default function ViewGrid({columns, data, rowId = 'id', sorting = true, sortBy, wrap = false, emptyText = 'No records to display', maxHeight}) {

    const theme = useTheme();
    const [paginationModel, setPaginationModel] = useState({page: 0, pageSize: PAGE_SIZE});

    // two columns may show the same field (the name and the id of a tag)
    const gridColumns = columns.map((column, index) => ({
        field: columns.findIndex(other => other.field === column.field) === index ? column.field : `${column.field}__${index}`,
        headerName: column.title,
        ...columnWidth(column),
        align: column.align ?? 'left',
        headerAlign: column.align ?? 'left',
        ...(column.separated ? {cellClassName: 'separated', headerClassName: 'separated'} : {}),
        sortable: sorting && column.sorting !== false,
        // the rows themselves are compared, as in the other tables
        valueGetter: (value, row) => row,
        sortComparator: (a, b) => compareRows(column, a, b),
        renderCell: ({row}) => column.render != null ? column.render(row)
            : column.type === 'boolean' ? <BooleanCell value={row[column.field]}/> : cellText(column, row)
    }));

    return (
        <Box sx={{display: 'flex', flexDirection: 'column', maxHeight}}>
            <DataGrid
                {...GRID_SCROLLBARS.props}
                rows={data}
                columns={gridColumns}
                getRowId={row => row[rowId]}
                density="compact"
                getRowHeight={wrap ? () => 'auto' : undefined}
                initialState={sortBy != null ? {sorting: {sortModel: [{field: sortBy, sort: 'asc'}]}} : undefined}
                paginationModel={paginationModel}
                onPaginationModelChange={setPaginationModel}
                pageSizeOptions={[PAGE_SIZE]}
                hideFooter={data.length <= PAGE_SIZE}
                slotProps={{basePagination: {material: {showFirstButton: true, showLastButton: true}}}}
                // a double click selects the text of a cell, ready to copy
                onCellDoubleClick={(params, event) => selectCellText(event)}
                disableVirtualization
                disableColumnFilter
                disableColumnMenu
                disableRowSelectionOnClick
                localeText={{noRowsLabel: emptyText}}
                getRowClassName={params => params.indexRelativeToCurrentPage % 2 === 1 ? 'row-odd' : 'row-even'}
                sx={{
                    ...TABLE_ICONS,
                    ...GRID_SCROLLBARS.sx,
                    ...NO_CLICK_FRAME,
                    // one line as high as in the other tables
                    ...(wrap ? {'& .MuiDataGrid-cell': {py: '7.5px', overflowWrap: 'anywhere', alignContent: 'center'}} : {}),
                    '& .separated': {borderLeft: '1px solid', borderLeftColor: 'divider'},
                    border: 0,
                    borderRadius: 0,
                    colorScheme: theme.palette.mode,
                    '--DataGrid-containerBackground': getTableHeaderBackgroundColor(theme),
                    '& .MuiDataGrid-columnHeader': {backgroundColor: getTableHeaderBackgroundColor(theme)},
                    '& .row-odd': {backgroundColor: rowColor(theme, 0.04)},
                    '& .row-even': {backgroundColor: rowColor(theme, 0.02)},
                    '& .row-odd:hover, & .row-even:hover': {backgroundColor: rowColor(theme, 0.08)}
                }}
            />
        </Box>
    );
}
