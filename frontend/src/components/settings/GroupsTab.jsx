import React, {useContext} from "react";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import BucketsContext from "../../context/buckets/BucketsContext";
import GroupsContext from "../../context/groups/GroupsContext";
import UsersContext from "../../context/users/UsersContext";
import RolesContext from "../../context/roles/RolesContext";
import TeamsContext from "../../context/teams/TeamsContext";
import {getGroupMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import {accessTab, BUCKET_COLUMNS, linkedCount, linkedTab} from "../utils/LinkedItems";
import {copyName, DESCRIPTION_FIELD, detailsTab} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['shortName', 'name', 'description', 'bucketsIds', 'usersIds', 'roleId', 'teamsIds'];
const DETAILS = [
    {title: 'Short name', field: 'shortName', required: true, max: 5},
    {title: 'Name', field: 'name', min: 5, max: 30},
    DESCRIPTION_FIELD
];
const EMPTY = {shortName: '', ...getGroupMapper()};

// a group may have only a short name
const nameOf = group => group.name || group.shortName;
const COLUMNS = [{title: 'Name', field: 'name', render: nameOf}];
const SEARCH_COLUMNS = ['shortName', 'name', 'description'].map(field => ({field}));

export default function GroupsTab() {

    const {roles, fetchRoles} = useContext(RolesContext);
    const {groups, fetchGroups, addGroup, editGroup, removeGroup} = useContext(GroupsContext);
    const {buckets, fetchBuckets, notifyBuckets} = useContext(BucketsContext);
    const {users, fetchUsers} = useContext(UsersContext);
    const {teams, fetchTeams} = useContext(TeamsContext);
    useLoaded(roles, fetchRoles);
    useLoaded(groups, fetchGroups);
    useLoaded(buckets, fetchBuckets);
    useLoaded(users, fetchUsers);
    useLoaded(teams, fetchTeams);

    const {save, remove, duplicate, messageBox} = useItemRequests({
        path: 'groups', fields: FIELDS, getMapper: getGroupMapper,
        onAdded: group => {
            addGroup(group);
            notifyBuckets('GROUP', group.id, group.bucketsIds);
        },
        onEdited: group => {
            editGroup(group);
            notifyBuckets('GROUP', group.id, group.bucketsIds);
        },
        onRemoved: id => {
            removeGroup(id);
            notifyBuckets('GROUP', id, []);
        }
    });

    // the same short name (at most 5 characters), the name with "copy"
    const duplicateGroup = group => duplicate({...group,
        name: copyName(nameOf(group), (groups ?? []).map(nameOf), 30, ' ')});

    return (
        <>
            <MasterDetail
                title="Groups"
                help="Groups put the buckets in order, for example by environment or application. In the project data a user chooses a group and sees only its buckets."
                itemName="group"
                nameOf={nameOf}
                tableKey={getProjectTableKey('settings-groups')}
                columns={COLUMNS}
                searchColumns={SEARCH_COLUMNS}
                data={groups}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="bucketsIds"
                notUsed={group => buckets != null && linkedCount(buckets, group.bucketsIds) === 0 ? 'No buckets in the group' : null}
                split={['details', 'bucketsIds']}
                tabs={[
                    detailsTab(DETAILS),
                    linkedTab({field: 'bucketsIds', label: 'Buckets', page: 'buckets', columns: BUCKET_COLUMNS, data: buckets,
                        emptyText: 'There are no buckets in this group.'}),
                    accessTab({users, roles, teams})
                ]}
                onRefresh={() => [fetchGroups, fetchBuckets, fetchUsers, fetchTeams].forEach(read => read())}
                onSave={save}
                onDelete={remove}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicateGroup}]}
                deleteText={() => 'Its buckets stay.'}
            />
            {messageBox}
        </>
    );
}
