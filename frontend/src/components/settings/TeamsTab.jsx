import React, {useContext, useEffect, useMemo, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getDeleteOptions, getPostOptions, getPutOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {convertNullValuesInObject} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import TeamsContext from "../../context/teams/TeamsContext";
import UsersContext from "../../context/users/UsersContext";
import RolesContext from "../../context/roles/RolesContext";
import {getTeamMapper} from "../../utils/NullValueMappers";
import {getBaseUrl} from "../../utils/UrlBuilder";
import BucketsContext from "../../context/buckets/BucketsContext";
import ViewsContext from "../../context/views/ViewsContext";
import GroupsContext from "../../context/groups/GroupsContext";
import MasterDetail, {DetailFields, fieldErrors, linkedCount, LinkedItems} from "../utils/MasterDetail";
import {getUserColumns} from "../dialogs/SelectUsersDialog";

const FIELDS = ['name', 'description', 'usersIds'];
const DETAILS = [
    {title: 'Name', field: 'name', required: true, max: 30},
    {title: 'Description', field: 'description', max: 250, multiline: true}
];
const EMPTY_TEAM = getTeamMapper();

export default function TeamsTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const {roles, fetchRoles} = useContext(RolesContext);
    const {teams, fetchTeams, addTeam, editTeam, removeTeam} = useContext(TeamsContext);
    const {users, fetchUsers, notifyUsers} = useContext(UsersContext);
    const {notifyBuckets} = useContext(BucketsContext);
    const {notifyViews} = useContext(ViewsContext);
    const {notifyGroups} = useContext(GroupsContext);

    useEffect(() => {
        if (roles == null)
            fetchRoles();
    }, [roles]);

    useEffect(() => {
        if (teams == null)
            fetchTeams();
    }, [teams]);

    useEffect(() => {
        if (users == null)
            fetchUsers();
    }, [users]);

    const userColumns = useMemo(() => getUserColumns(roles), [roles]);

    // shows why a request was refused; it stays refused for the page (the draft isn't closed)
    const refused = error => {
        setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
        return Promise.reject();
    };

    const save = ({id, name, description, usersIds}, original) =>
        fetch(getBaseUrl('teams'), original == null
            ? getPostOptions({name, description, usersIds}) : getPutOptions({id, name, description, usersIds}))
            .then(handleErrors)
            .then(result => {
                const team = convertNullValuesInObject(result, getTeamMapper());
                if (original == null)
                    addTeam(team);
                else
                    editTeam(team);
                notifyUsers('TEAM', team.id, team.usersIds);
                return team;
            }, refused);

    const remove = ({id}) => fetch(getBaseUrl(`teams/${id}`), getDeleteOptions())
        .then(handleErrors)
        .then(() => {
            removeTeam(id);
            notifyUsers('TEAM', id, []);
            notifyBuckets('TEAM', id, []);
            notifyGroups('TEAM', id, []);
            notifyViews('TEAM', id, []);
        }, refused);

    const tabs = [
        {
            key: 'details', label: 'Details',
            errors: draft => fieldErrors(DETAILS, draft),
            render: props => <DetailFields fields={DETAILS} {...props}/>
        },
        {
            key: 'users', label: 'Users',
            count: team => linkedCount(users, team.usersIds),
            render: ({item, original, editing, change}) =>
                <LinkedItems columns={userColumns} data={users} ids={item.usersIds} originalIds={original?.usersIds}
                             editing={editing} onChange={usersIds => change({usersIds})} emptyText="There are no users in this team."/>
        }
    ];

    return (
        <>
            <MasterDetail
                title="Teams"
                itemName="team"
                tableKey={getProjectTableKey('settings-teams')}
                data={teams}
                emptyItem={EMPTY_TEAM}
                fields={FIELDS}
                tabs={tabs}
                onRefresh={() => {
                    fetchTeams();
                    fetchUsers();
                }}
                onSave={save}
                onDelete={remove}
                deleteText={() => 'Its users lose the access it gives.'}
            />
            <MessageBox config={messageBox} onClose={() => setMessageBox({...messageBox, open: false})}/>
        </>
    );
}
