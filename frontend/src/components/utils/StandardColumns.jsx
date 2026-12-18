import React from 'react';

export const getColumnName = (width) => {
    if (width != null)
        return {
            title: 'Name',
            field: 'name',
            type: 'string',
            editable: 'always',
            filtering: true,
            // width: {width},
            cellStyle: {width: {width}}
        };
    else
        return {
            title: 'Name',
            field: 'name',
            type: 'string',
            editable: 'always',
            filtering: true
        };
};

export const getColumnDescription = (width) => {
    if (width != null) {
        return {
            title: 'Description',
            field: 'description',
            type: 'string',
            editable: 'always',
            filtering: true,
            // width: {width},
            cellStyle: {width: {width}}
        };
    } else
        return {
            title: 'Description',
            field: 'description',
            type: 'string',
            editable: 'always',
            filtering: true
        };
};

export const getColumnModifiedAt = () => {
    return {
        title: 'Modified at',
        field: 'modifiedAt',
        type: 'datetime',
        editable: 'never',
        filtering: false,
        render: rowData => (
            <div>
                {rowData != null ? rowData['modifiedAt'] != null ? new Date(rowData['modifiedAt']).toLocaleString() : null : null}
            </div>
        )

    };
};

export const getColumnModifiedBy = () => {
    return {
        title: 'Modified by',
        field: 'modifiedBy',
        editable: 'never'
    };
};
