import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getRolesNames} from "../../utils/JsonHelper";
import RolesContext from "../../context/roles/RolesContext";
import UsersContext from "../../context/users/UsersContext";
import TeamsContext from "../../context/teams/TeamsContext";
import {getManageUserMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import {linkedTab, NAME_COLUMNS, USER_ICON_COLUMN} from "../utils/LinkedItems";
import {detailsTab} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";
import ApiTokens from "./ApiTokens";

const FIELDS = ['username', 'rolesIds', 'teamsIds'];
const COLUMNS = [USER_ICON_COLUMN, {title: 'Name', field: 'username'}];
const SEARCH_COLUMNS = [{title: 'Name', field: 'username'}];

/** The users of the project: here only their teams are changed, the rest is in Management. */
export default function UsersTab() {

    const {users, fetchUsers, editUser} = useContext(UsersContext);
    const {roles, fetchRoles} = useContext(RolesContext);
    const {teams, fetchTeams, notifyTeams} = useContext(TeamsContext);
    useLoaded(users, fetchUsers);
    useLoaded(roles, fetchRoles);
    useLoaded(teams, fetchTeams);

    const {save, messageBox} = useItemRequests({
        path: 'users', fields: FIELDS, getMapper: getManageUserMapper,
        onEdited: user => {
            editUser(user);
            notifyTeams('USER', user.id, user.teamsIds);
        }
    });

    const details = [
        {title: 'Name', field: 'username', editable: false},
        {title: 'Role', field: 'rolesIds', editable: false, render: user => getRolesNames(roles, user.rolesIds)},
        {title: 'Enabled', field: 'enabled', type: 'boolean', editable: false}
    ];

    return (
        <>
            <MasterDetail
                title="Users"
                help="The users of this project. Here they are assigned to teams, which give them access, and get API tokens for AI agents and robots. Accounts, roles and projects of the users are managed by a SUPER user in Management."
                itemName="user"
                nameOf={user => user.username}
                tableKey={getProjectTableKey('settings-users')}
                columns={COLUMNS}
                searchColumns={SEARCH_COLUMNS}
                data={users}
                fields={FIELDS}
                infoTab="teamsIds"
                split={['details', 'teamsIds']}
                tabs={[
                    detailsTab(details),
                    linkedTab({field: 'teamsIds', label: 'Teams', page: 'teams', columns: NAME_COLUMNS, data: teams,
                        emptyText: 'The user is in no team.'}),
                    {key: 'apiTokens', label: 'API tokens', existing: true,
                        render: ({item}) => <ApiTokens user={item} roleName={getRolesNames(roles, item.rolesIds)}/>}
                ]}
                onRefresh={() => {
                    fetchUsers();
                    fetchTeams();
                }}
                canAdd={false}
                onSave={save}
            />
            {messageBox}
        </>
    );
}
