import React from 'react';
import PropTypes from 'prop-types';
import SelectMultiDialog from "../utils/SelectMultiDialog";
import {getColumnModifiedAt, getColumnModifiedBy} from "../utils/StandardColumns";
import {getUserColumns} from "../utils/LinkedItems";

SelectUsersDialog.propTypes = {
    users: PropTypes.array.isRequired,
    roles: PropTypes.array.isRequired,
    rowData: PropTypes.object.isRequired,
    onChange: PropTypes.func.isRequired
}

export default function SelectUsersDialog(props) {

    const columns = [
        ...getUserColumns(props.roles),
        getColumnModifiedAt(),
        getColumnModifiedBy()
    ]

    return (
        <SelectMultiDialog
            columns={columns}
            data={props.users}
            ids={props.rowData['usersIds'] != null ? props.rowData['usersIds'] : []}
            tooltipTitle={'Select users'}
            dialogTitle={'Select users'}
            tableTitle={(props.rowData['name'] || '-')}
            maxWidth='lg' //'xs' | 'sm' | 'md' | 'lg' | 'xl' | false
            onChange={props.onChange}
        />
    );
}