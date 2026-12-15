import MaterialTable from '@material-table/core';
import React, {createRef, useContext, useEffect, useState} from "react";
import useTableState from "../../utils/TableState";
import {selectCellText} from "../../utils/TableCellSelect";
import {MessageBox} from "../utils/MessageBox";
import {
    getManagementTableHeight,
    getPageSizeOptions,
    getPostOptions,
    getPutOptions,
    getTableHeaderBackgroundColor,
    getTableRowBackgroundColor,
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
    Refresh,
    VpnKey as ResetPasswordIcon
} from "@mui/icons-material";
import SelectRoleLookup from "../lookup/SelectRoleLookup";
import SelectProjectsDialog from "../dialogs/SelectProjectsDialog";
import {useTheme} from "@mui/material";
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
import TableContainer from "../utils/TableContainer";

const editRolesComponent = (roles) => props =>
    <SelectRoleLookup rowData={props.rowData} roles={roles} onChange={props.onChange}/>;
const selectProjectComponent = (projects) => props =>
    <SelectProjectsDialog
        projects={projects != null ? projects : []}
        rowData={props.rowData}
        onChange={props.onChange}
    />
export default function UsersTab() {

    const theme = useTheme();
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const [resetPasswordDialog, setResetPasswordDialog] = useState({open: false, username: null});
    const [deleteUserDialog, setDeleteUserDialog] = useState({open: false, user: null});
    const [restoreUserDialog, setRestoreUserDialog] = useState({open: false});
    const tableState = useTableState('management-users');
    const tableRef = createRef();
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

    return (
        <div onDoubleClick={selectCellText}>
            <MaterialTable
                title='Users'
                tableRef={tableRef}
                columns={tableState.columns([
                    getColumnId(),
                    {
                        title: 'State',
                        filtering: false,
                        cellStyle: {width: '1%'},
                        editable: 'never',
                        searchable: false,
                        maxColumnSort: 0,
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
                ])}
                data={tableState.data(users != null ? users : [])}
                key={tableState.key}
                {...tableState.callbacks}
                options={{
                    ...tableState.options,
                    pageSizeOptions: getPageSizeOptions(),
                    paginationType: 'stepped',
                    actionsColumnIndex: -1,
                    maxColumnSort: 1,
                    search: true,
                    filtering: tableState.filtering,
                    debounceInterval: 700,
                    padding: 'dense',
                    cellStyle: {whiteSpace: 'nowrap'},
                    headerStyle: {
                        position: 'sticky',
                        top: 0,
                        backgroundColor: getTableHeaderBackgroundColor(theme),
                        zIndex: 2
                    },
                    maxBodyHeight: getManagementTableHeight(),
                    minBodyHeight: getManagementTableHeight(),
                    rowStyle: rowData => ({backgroundColor: getTableRowBackgroundColor(rowData, theme)})
                }}
                components={{
                    Container: TableContainer
                }}
                actions={[
                    rowData => ({
                        icon: ResetPasswordIcon,
                        tooltip: 'Reset Password',
                        onClick: (event, rowData) => {
                            setResetPasswordDialog({open: true, username: rowData.username});
                        }
                    }),
                    // soft delete, confirmed by typing the user name
                    rowData => ({
                        icon: DeleteIcon,
                        tooltip: 'Delete',
                        onClick: (event, rowData) => {
                            setDeleteUserDialog({open: true, user: rowData});
                        }
                    }),
                    {
                        icon: Refresh,
                        tooltip: 'Refresh',
                        isFreeAction: true,
                        onClick: () => fetchUsers()
                    },
                    {
                        icon: tableState.filterIcon,
                        tooltip: 'Enable/disable filter',
                        isFreeAction: true,
                        onClick: tableState.toggleFiltering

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
