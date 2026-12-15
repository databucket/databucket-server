import React, {useContext, useEffect, useMemo, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {MessageBox} from "../utils/MessageBox";
import {
    getPutOptions,
    getUserIcon
} from "../../utils/MaterialTableHelper";
import {
    arraysEquals,
    convertNullValuesInObject,
    getArrayLengthStr,
    getRolesNames,
    getSelectedValues,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {handleErrors} from "../../utils/FetchHelper";
import RolesContext from "../../context/roles/RolesContext";
import UsersContext from "../../context/users/UsersContext";
import {
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnModifiedAt,
    getColumnModifiedBy,
} from "../utils/StandardColumns";
import {getManageUserMapper} from "../../utils/NullValueMappers";
import SelectTeamsDialog from "../dialogs/SelectTeamsDialog";
import TeamsContext from "../../context/teams/TeamsContext";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SettingsGrid from "../utils/SettingsGrid";

const NO_USERS = [];

export default function UsersTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const usersContext = useContext(UsersContext);
    const {users, fetchUsers, editUser} = usersContext;
    const rolesContext = useContext(RolesContext);
    const {roles, fetchRoles} = rolesContext;
    const teamsContext = useContext(TeamsContext);
    const {teams, fetchTeams, notifyTeams} = teamsContext;

    const changeableFields = ['id', 'username', 'rolesIds', 'teamsIds'];
    const userSpecification = {
        username: {title: 'Username', check: ['notEmpty', 'min1', 'max50']}
    };

    useEffect(() => {
        if (users == null)
            fetchUsers();
    }, [users, fetchUsers]);

    useEffect(() => {
        if (roles == null)
            fetchRoles();
    }, [roles, fetchRoles]);

    useEffect(() => {
        if (teams == null)
            fetchTeams();
    }, [teams, fetchTeams]);

    const tableColumns = useMemo(() => [
        {
            title: '',
            field: 'enabled',
            width: 50,
            filtering: false,
            editable: 'never',
            searchable: false,
            sorting: false,
            render: (rowData) => getUserIcon(rowData)
        },
        {title: 'Name', field: 'username', editable: 'onAdd', filtering: true,},
        {
            title: 'Role', field: 'rolesIds', filtering: false, editable: 'never', sorting: false,
            render: rowData => getRolesNames(roles, rowData['rolesIds'])
        },
        {
            title: 'Teams', field: 'teamsIds', filtering: false, searchable: false, sorting: false,
            render: rowData => getArrayLengthStr(rowData['teamsIds']),
            editComponent: props => (
                <SelectTeamsDialog
                    teams={teams != null ? teams : []}
                    rowData={props.rowData}
                    onChange={props.onChange}
                />
            )
        },
        getColumnCreatedBy(),
        getColumnCreatedAt(),
        getColumnModifiedBy(),
        getColumnModifiedAt()
    ], [roles, teams]);

    return (
        <div>
            <SettingsGrid
                title='Users'
                tableKey={getProjectTableKey('settings-users')}
                columns={tableColumns}
                data={users ?? NO_USERS}
                height='100vh'
                onRefresh={() => fetchUsers()}
                editable={{
                    onRowUpdate: (newData, oldData) =>
                        new Promise((resolve, reject) => {
                            if (!isItemChanged(oldData, newData, changeableFields)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'info',
                                    title: 'Nothing changed',
                                    message: ''
                                });
                                reject();
                                return;
                            }

                            let message = validateItem(newData, userSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'warning',
                                    title: 'Item is not valid!',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            const payload = getSelectedValues(newData, changeableFields);

                            fetch(getBaseUrl('users'), getPutOptions(payload))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((user) => {
                                    if (user != null) {
                                        editUser(convertNullValuesInObject(user, getManageUserMapper()));
                                        if (!arraysEquals(newData, oldData, 'teamsIds'))
                                            notifyTeams('USER', user.id, user['teamsIds']);
                                        resolve();
                                    }
                                });
                        })
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </div>
    )
}
