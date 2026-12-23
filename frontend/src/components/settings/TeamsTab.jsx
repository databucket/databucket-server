import React, {useContext, useMemo} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import TeamsContext from "../../context/teams/TeamsContext";
import UsersContext from "../../context/users/UsersContext";
import RolesContext from "../../context/roles/RolesContext";
import BucketsContext from "../../context/buckets/BucketsContext";
import ViewsContext from "../../context/views/ViewsContext";
import GroupsContext from "../../context/groups/GroupsContext";
import {getTeamMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import {getUserColumns, linkedTab} from "../utils/LinkedItems";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'usersIds'];
const DETAILS = [NAME_FIELD, DESCRIPTION_FIELD];
const EMPTY = getTeamMapper();

export default function TeamsTab() {

    const {roles, fetchRoles} = useContext(RolesContext);
    const {teams, fetchTeams, addTeam, editTeam, removeTeam} = useContext(TeamsContext);
    const {users, fetchUsers, notifyUsers} = useContext(UsersContext);
    const {notifyBuckets} = useContext(BucketsContext);
    const {notifyViews} = useContext(ViewsContext);
    const {notifyGroups} = useContext(GroupsContext);
    useLoaded(roles, fetchRoles);
    useLoaded(teams, fetchTeams);
    useLoaded(users, fetchUsers);

    const {save, remove, messageBox} = useItemRequests({
        path: 'teams', fields: FIELDS, getMapper: getTeamMapper,
        onAdded: team => {
            addTeam(team);
            notifyUsers('TEAM', team.id, team.usersIds);
        },
        onEdited: team => {
            editTeam(team);
            notifyUsers('TEAM', team.id, team.usersIds);
        },
        onRemoved: id => {
            removeTeam(id);
            [notifyUsers, notifyBuckets, notifyGroups, notifyViews].forEach(notify => notify('TEAM', id, []));
        }
    });

    const userColumns = useMemo(() => getUserColumns(roles), [roles]);

    return (
        <>
            <MasterDetail
                title="Teams"
                help="Teams give access to many users at once: a bucket, a group or a view is shared with a team, and everyone in the team can use it."
                itemName="team"
                tableKey={getProjectTableKey('settings-teams')}
                data={teams}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="usersIds"
                split
                tabs={[
                    detailsTab(DETAILS),
                    linkedTab({field: 'usersIds', label: 'Users', page: 'users', columns: userColumns, data: users,
                        emptyText: 'There are no users in this team.'})
                ]}
                onRefresh={() => {
                    fetchTeams();
                    fetchUsers();
                }}
                onSave={save}
                onDelete={remove}
                deleteText={() => 'Its users lose the access it gives.'}
            />
            {messageBox}
        </>
    );
}
