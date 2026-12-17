import React from 'react';

export const getColumnId = () => {
    return {
        title: 'Id',
        field: 'id',
        type: 'numeric',
        editable: 'never',
        filtering: true,
        // width: '1%',
        cellStyle: {width: '1%'}
    };
};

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

export const getColumnEnabled = () => {
    return {
        title: 'Enabled',
        field: 'enabled',
        type: 'boolean',
        // width: '1%',
        cellStyle: {width: '1%'}
    };
};

export const getColumnExpirationDate = () => {
    return {
        title: 'Expiration date',
        field: 'expirationDate',
        type: 'datetime',
        editable: 'always',
        filtering: false,
        render: rowData => (
            <div>
                {rowData != null ? rowData['expirationDate'] != null ? new Date(rowData['expirationDate']).toLocaleString() : null : null}
            </div>
        )
    };
};

export const getColumnCreatedAt = () => {
    return {
        title: 'Created at',
        field: 'createdAt',
        type: 'datetime',
        editable: 'never',
        filtering: false,
        render: rowData => (
            <div>
                {rowData != null ? rowData['createdAt'] != null ? new Date(rowData['createdAt']).toLocaleString() : null : null}
            </div>
        )
    };
};

export const getColumnCreatedBy = () => {
    return {
        title: 'Created by',
        field: 'createdBy',
        editable: 'never'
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
