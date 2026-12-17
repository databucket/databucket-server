import React from 'react';
import PropTypes from 'prop-types';
import SelectMultiDialog from "../utils/SelectMultiDialog";
import {getColumnModifiedAt, getColumnModifiedBy} from "../utils/StandardColumns";
import {getRolesNames} from "../../utils/JsonHelper";
import {getUserIcon} from "../../utils/TableHelper";

SelectUsersDialog.propTypes = {
    users: PropTypes.array.isRequired,
    roles: PropTypes.array.isRequired,
    rowData: PropTypes.object.isRequired,
    onChange: PropTypes.func.isRequired
}

export const getUserColumns = roles => [
    {filtering: false, searchable: false, sorting: false, render: user => getUserIcon(user)},
    {title: 'Name', field: 'username'},
    {title: 'Role', field: 'rolesIds', sorting: false, render: user => getRolesNames(roles, user.rolesIds)}
];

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