import React from 'react';
import PropTypes from 'prop-types';
import {createTagLookup} from '../../utils/JsonHelper';
import ViewGrid from './ViewGrid';

// A data row without its properties, above their editor (the Data details dialog and page)

DataRowTable.propTypes = {
    dataRow: PropTypes.object,
    tags: PropTypes.array
};

export default function DataRowTable({dataRow, tags}) {

    const tagsLookup = createTagLookup(tags);
    const columns = [
        {title: 'Id', field: 'id', type: 'numeric'},
        // a tag that isn't in the list (yet) has no name: its id is in the next column
        {title: 'Tag name', field: 'tagId', render: row => tagsLookup[row.tagId] ?? ''},
        {title: 'Tag id', field: 'tagId', type: 'numeric', width: 80},
        {title: 'Reserved', field: 'reserved', type: 'boolean'},
        {title: 'Owner', field: 'owner'},
        {title: 'Created at', field: 'createdAt', type: 'datetime', editable: 'never'},
        {title: 'Created by', field: 'createdBy'},
        {title: 'Modified at', field: 'modifiedAt', type: 'datetime', editable: 'never'},
        {title: 'Modified by', field: 'modifiedBy'}
    ];

    return <ViewGrid columns={columns} data={dataRow != null ? [dataRow] : []} sorting={false}/>;
}
