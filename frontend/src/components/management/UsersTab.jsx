import {AREA_PAGE_HEIGHT} from '../common/CustomAppBar';
import React, {useContext, useState} from "react";
import {getPostOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";
import {validateEmail} from "../../utils/Misc";
import {getManageUserMapper} from "../../utils/NullValueMappers";
import ManageUsersContext from "../../context/users/ManageUsersContext";
import ProjectsContext from "../../context/projects/ProjectsContext";
import RolesContext from "../../context/roles/RolesContext";
import ResetPasswordTab from "./ResetPasswordTab";
import DeleteUserDialog from "./DeleteUserDialog";
import RestoreUserDialog from "./RestoreUserDialog";
import {getManagementProjectsPath} from "../../route/AppRouter";
import MasterDetail from "../utils/MasterDetail";
import {linkedTab, NAME_COLUMNS, USER_ICON_COLUMN} from "../utils/LinkedItems";
import {DESCRIPTION_FIELD, detailsTab} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['username', 'email', 'description', 'enabled', 'expirationDate', 'rolesIds', 'projectsIds'];
const EMPTY = {username: '', email: null, description: null, enabled: true, expirationDate: null, rolesIds: [], projectsIds: []};
const COLUMNS = [USER_ICON_COLUMN, {title: 'Name', field: 'username'}];
const SEARCH_COLUMNS = ['id', 'username', 'email', 'description'].map(field => ({field}));

// one role per user (since 3.12.0); a higher role includes the lower ones
const ROLES = ['SUPER', 'ADMIN', 'MEMBER', 'ROBOT', 'AGENT'];

export default function UsersTab() {

    const [deleteUserDialog, setDeleteUserDialog] = useState({open: false, user: null});
    const [restoreUserDialog, setRestoreUserDialog] = useState({open: false});
    const {users, fetchUsers, addUser, editUser, removeUser} = useContext(ManageUsersContext);
    const {roles, fetchRoles} = useContext(RolesContext);
    const {projects, fetchProjects, notifyProjects} = useContext(ProjectsContext);
    useLoaded(users, fetchUsers);
    useLoaded(roles, fetchRoles);
    useLoaded(projects, fetchProjects);

    const isUsedByPrograms = user => (roles ?? []).some(({id, name}) =>
        user?.rolesIds?.includes(id) && (name === 'ROBOT' || name === 'AGENT'));

    // the name of a deleted user: restore it? The draft stays until answered.
    const askToRestore = user => new Promise((resolve, reject) => setRestoreUserDialog({
        open: true, user,
        onRestored: restored => {
            setRestoreUserDialog({open: false});
            resolve(restored);
        },
        onCancel: () => {
            setRestoreUserDialog({open: false});
            reject();
        }
    }));

    const create = user => fetch(getBaseUrl('manage/users'), getPostOptions(user))
        .then(response => response.status === 406
            ? response.clone().json().catch(() => ({})).then(body => body.deletedUser ? askToRestore(user) : handleErrors(response))
            : handleErrors(response));

    const {save, messageBox} = useItemRequests({
        path: 'manage/users', fields: FIELDS, getMapper: getManageUserMapper, create,
        onAdded: user => {
            addUser(user);
            notifyProjects('USER', user.id, user.projectsIds);
        },
        onEdited: user => {
            editUser(user);
            notifyProjects('USER', user.id, user.projectsIds);
        }
    });

    const details = [
        {title: 'Id', field: 'id', editable: false, existing: true},
        {title: 'Name', field: 'username', editable: 'onAdd', required: true, max: 50, help: 'It can\'t be changed later.'},
        {title: 'Email', field: 'email', validate: email => validateEmail(email) ? null : 'Not a valid email address',
            help: 'For resetting the password and single sign-on.'},
        {...DESCRIPTION_FIELD, max: 200},
        {
            title: 'Role', field: 'rolesIds', type: 'select', help: 'A higher role includes the lower ones.',
            toChoice: ids => ids?.[0], fromChoice: id => id == null ? [] : [id],
            options: (roles ?? []).map(({id, name}) => ({value: id, text: name}))
                .sort((a, b) => ROLES.indexOf(a.text) - ROLES.indexOf(b.text))
        },
        {title: 'Enabled', field: 'enabled', type: 'boolean', help: 'Only enabled users can sign in.'},
        {title: 'Expiration date', field: 'expirationDate', type: 'datetime', emptyText: 'Never',
            help: 'After it the user can\'t sign in. Empty: never.'}
    ];

    return (
        <>
            <MasterDetail
                title="Users"
                help="The accounts of everyone and everything that uses Databucket: people, test robots and AI agents. Each has one role and the projects it can work in. Robots and AI agents work best with an API token, made by an admin of the project in Settings > Users > API tokens."
                itemName="user"
                nameOf={user => user.username}
                tableKey="management-users"
                height={AREA_PAGE_HEIGHT}
                columns={COLUMNS}
                searchColumns={SEARCH_COLUMNS}
                data={users}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="projectsIds"
                split={['details', 'projectsIds']}
                tabs={[
                    detailsTab(details),
                    linkedTab({field: 'projectsIds', label: 'Projects', page: getManagementProjectsPath, columns: NAME_COLUMNS, data: projects,
                        emptyText: 'The user is in no project.'}),
                    {
                        // a reset is its own action, saved at once: it doesn't change the edited user
                        key: 'password', label: 'Password', existing: true,
                        // nobody signs in to the account of a script or an agent to change the password
                        render: ({item, original}) => <ResetPasswordTab username={item.username}
                                                                        forceChange={!isUsedByPrograms(original ?? item)}/>
                    }
                ]}
                onRefresh={() => {
                    fetchUsers();
                    fetchProjects();
                }}
                onSave={save}
                // soft delete, confirmed in the dialog by typing the user name
                onDelete={async user => setDeleteUserDialog({open: true, user})}
                ownQuestion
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
            {messageBox}
        </>
    );
}
