import React, {useMemo} from 'react';
import SettingsGrid from './SettingsGrid';

// A list edited in a dialog (enum items, columns, properties, task actions, indexes): its rows have an order of their own,
// so the headers don't sort, there are no pages and, with onMoveRow(from, to), a row can be dragged onto another one to
// move it there. The rows need no id: they are known by their positions in data.
// columns, toolbarActions and the rest: as in SettingsGrid; the column # (the position) is added here.
// readOnly: the list is only shown. Otherwise a click in a cell edits it (SettingsGrid cellEditing): no Edit of a row.
// editable: {onRowAdd(newRow), onRowUpdate(newRow, oldRow, index), onRowDelete(oldRow, index)}

const POSITION = {
    title: '#', field: 'id', editable: 'never', searchable: false, width: 56,
    render: row => row.id + 1
};

export default function ListGrid({columns, data, editable, readOnly = false, onMoveRow, ...props}) {

    const rows = useMemo(() => data.map((item, index) => ({...item, id: index})), [data]);
    const listColumns = [POSITION, ...columns].map(column => ({...column, sorting: false}));

    const withoutPosition = ({id, ...row}) => row;

    return (
        <SettingsGrid
            {...props}
            columns={listColumns}
            data={rows}
            onMoveRow={readOnly ? undefined : onMoveRow}
            editable={readOnly ? {} : {
                onRowAdd: editable.onRowAdd != null ? row => editable.onRowAdd(withoutPosition(row)) : undefined,
                onRowUpdate: (row, old) => editable.onRowUpdate(withoutPosition(row), data[old.id], old.id),
                onRowDelete: old => editable.onRowDelete(data[old.id], old.id)
            }}
            paging={false}
            filterable={false}
            cellEditing={!readOnly && editable.onRowUpdate != null}
        />
    );
}
