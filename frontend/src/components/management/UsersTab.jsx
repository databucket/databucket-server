import React, {useContext, useEffect, useMemo, useState} from "react";
import {MessageBox} from "../utils/MessageBox";
import {
    getPostOptions,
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
import {
    DeleteOutline as DeleteIcon,
    VpnKey as ResetPasswordIcon
} from "@mui/icons-material";
import SelectRoleLookup from "../lookup/SelectRoleLookup";
import SelectProjectsDialog from "../dialogs/SelectProjectsDialog";
import {handleErrors} from "../../utils/FetchHelper";
import ResetPasswordDialog from "./ResetPasswordDialog";
import DeleteUserDialog from "./DeleteUserDialog";
import RestoreUserDialog from "./RestoreUserDialog";
import RolesContext from "../../context/roles/RolesContext";
import ManageUsersContext from "../../context/users/ManageUsersContext";
import ProjectsContext from "../../context/projects/ProjectsContext";
import {
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnDescription,
    getColumnEnabled,
    getColumnExpirationDate,
    getColumnId,
    getColumnModifiedAt,
    getColumnModifiedBy,
} from "../utils/StandardColumns";
import {getManageUserMapper} from "../../utils/NullValueMappers";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SettingsGrid from "../utils/SettingsGrid";

const editRolesComponent = (roles) => props =>
    <SelectRoleLookup rowData={props.rowData} roles={roles} onChange={props.onChange}/>;
const selectProjectComponent = (projects) => props =>
    <SelectProjectsDialog
        projects={projects != null ? projects : []}
        rowData={props.rowData}
        onChange={props.onChange}
    />
const NO_USERS = [];

export default function UsersTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const [resetPasswordDialog, setResetPasswordDialog] = useState({open: false, username: null});
    const [deleteUserDialog, setDeleteUserDialog] = useState({open: false, user: null});
    const [restoreUserDialog, setRestoreUserDialog] = useState({open: false});
    const usersContext = useContext(ManageUsersContext);
    const {users, fetchUsers, addUser, editUser, removeUser} = usersContext;
    const rolesContext = useContext(RolesContext);
    const {roles, fetchRoles} = rolesContext;
    const projectsContext = useContext(ProjectsContext);
    const {projects, fetchProjects, notifyProjects} = projectsContext;
    const changeableFields = ['id', 'username', 'email', 'description', 'enabled', 'expirationDate', 'rolesIds', 'projectsIds'];
    const userSpecification = {
        username: {title: 'Username', check: ['notEmpty', 'min1', 'max50']},
        email: {title: 'Email', check: ['email']},
        description: {title: 'Description', check: ['max200']}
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
        if (projects == null)
            fetchProjects();
    }, [projects, fetchProjects]);

    const tableColumns = useMemo(() => [
        getColumnId(),
        {
            title: 'State',
            field: 'state',
            width: 70,
            filtering: false,
            sorting: false,
            editable: 'never',
            searchable: false,
            render: (rowData) => getUserIcon(rowData)
        },
        getColumnEnabled(),
        {title: 'Name', field: 'username', editable: 'onAdd', filtering: true},
        {title: 'Email', field: 'email', filtering: true},
        getColumnDescription('20%'),
        {
            title: 'Role', field: 'rolesIds', filtering: false, sorting: false,
            render: rowData => getRolesNames(roles, rowData['rolesIds']),
            editComponent: editRolesComponent(roles)
        },
        {
            title: 'Projects', field: 'projectsIds', filtering: false, searchable: false, sorting: false,
            render: rowData => getArrayLengthStr(rowData['projectsIds']),
            editComponent: selectProjectComponent(projects)
        },
        getColumnExpirationDate(),
        getColumnCreatedAt(),
        getColumnCreatedBy(),
        getColumnModifiedAt(),
        getColumnModifiedBy()
    ], [roles, projects]);

    return (
        <div>
            <SettingsGrid
                title='Users'
                tableKey='management-users'
                columns={tableColumns}
                data={users ?? NO_USERS}
                height='calc(100vh - 48px)' // under the toolbar with the tabs
                onRefresh={() => fetchUsers()}
                rowActions={[
                    {
                        title: 'Reset Password',
                        icon: ResetPasswordIcon,
                        onClick: user => setResetPasswordDialog({open: true, username: user.username})
                    },
                    // soft delete, confirmed by typing the user name
                    {
                        title: 'Delete',
                        icon: DeleteIcon,
                        afterEdit: true,
                        onClick: user => setDeleteUserDialog({open: true, user})
                    }
                ]}
                editable={{
                    // the added row goes into the list, so not before it is loaded
                    onRowAdd: users == null ? undefined : newData =>
                        new Promise((resolve, reject) => {
                            let message = validateItem(newData, userSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'warning',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            const added = user => {
                                addUser(convertNullValuesInObject(user, getManageUserMapper()));
                                notifyProjects('USER', user.id, user['projectsIds']);
                                resolve();
                            };
                            fetch(getBaseUrl('manage/users'), getPostOptions(newData))
                                .then(response => response.status === 406
                                    ? response.clone().json().catch(() => ({}))
                                        .then(body => body.deletedUser ? body : handleErrors(response))
                                    : handleErrors(response))
                                .then(body => {
                                    if (body.deletedUser) // the name of a deleted user: restore it? The row stays open until answered.
                                        setRestoreUserDialog({
                                            open: true, user: newData,
                                            onRestored: user => {
                                                setRestoreUserDialog({open: false});
                                                added(user);
                                            },
                                            onCancel: () => {
                                                setRestoreUserDialog({open: false});
                                                reject();
                                            }
                                        });
                                    else
                                        added(body);
                                })
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                });
                        }),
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

                            fetch(getBaseUrl('manage/users'), getPutOptions(payload))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((user) => {
                                    if (user != null) {
                                        editUser(convertNullValuesInObject(user, getManageUserMapper()));
                                        if (!arraysEquals(newData, oldData, 'projectsIds'))
                                            notifyProjects('USER', user.id, user['projectsIds']);
                                        resolve();
                                    }
                                });
                        })
                }}
            />
            <ResetPasswordDialog
                open={resetPasswordDialog.open}
                username={resetPasswordDialog.username}
                onClose={() => setResetPasswordDialog({...resetPasswordDialog, open: false})}
            />
            <DeleteUserDialog
                open={deleteUserDialog.open}
                user={deleteUserDialog.user}
                onClose={() => setDeleteUserDialog({...deleteUserDialog, open: false})}
                onDeleted={user => {
                    removeUser(user.id);
                    notifyProjects('USER', user.id, []);
                }}
            />
            <RestoreUserDialog
                open={restoreUserDialog.open}
                user={restoreUserDialog.user}
                onRestored={user => restoreUserDialog.onRestored(user)}
                onCancel={() => restoreUserDialog.onCancel()}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </div>
    )
}
