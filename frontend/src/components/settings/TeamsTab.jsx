import React, {useContext, useEffect, useMemo, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {
    getDeleteOptions,
    getPostOptions,
    getPutOptions
} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {
    arraysEquals,
    convertNullValuesInObject,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import {
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnDescription,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName,
    getColumnUsers
} from "../utils/StandardColumns";
import TeamsContext from "../../context/teams/TeamsContext";
import UsersContext from "../../context/users/UsersContext";
import RolesContext from "../../context/roles/RolesContext";
import {getTeamMapper} from "../../utils/NullValueMappers";
import {getBaseUrl} from "../../utils/UrlBuilder";
import BucketsContext from "../../context/buckets/BucketsContext";
import ViewsContext from "../../context/views/ViewsContext";
import GroupsContext from "../../context/groups/GroupsContext";
import SettingsGrid from "../utils/SettingsGrid";

const NO_TEAMS = [];

export default function TeamsTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const rolesContext = useContext(RolesContext);
    const {roles, fetchRoles} = rolesContext;
    const teamContext = useContext(TeamsContext);
    const {teams, fetchTeams, addTeam, editTeam, removeTeam} = teamContext;
    const usersContext = useContext(UsersContext);
    const {users, fetchUsers, notifyUsers} = usersContext;
    const bucketContext = useContext(BucketsContext);
    const {notifyBuckets} = bucketContext;
    const viewsContext = useContext(ViewsContext);
    const {notifyViews} = viewsContext;
    const groupsContext = useContext(GroupsContext);
    const {notifyGroups} = groupsContext;
    const changeableFields = ['name', 'description', 'usersIds'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']}
    };

    useEffect(() => {
        if (roles == null)
            fetchRoles();
    }, [roles, fetchRoles]);

    useEffect(() => {
        if (teams == null)
            fetchTeams();
    }, [teams, fetchTeams]);

    useEffect(() => {
        if (users == null)
            fetchUsers();
    }, [users, fetchUsers]);

    const columns = useMemo(() => [
        getColumnName("20%"),
        getColumnDescription("20%"),
        getColumnUsers(users, roles),
        getColumnCreatedBy(),
        getColumnCreatedAt(),
        getColumnModifiedBy(),
        getColumnModifiedAt()
    ], [users, roles]);

    return (
        <div>
            <SettingsGrid
                title='Teams'
                tableKey={getProjectTableKey('settings-teams')}
                columns={columns}
                data={teams ?? NO_TEAMS}
                height='100vh'
                onRefresh={() => fetchTeams()}
                editable={{
                    // the added row goes into the list, so not before it is loaded
                    onRowAdd: teams == null ? undefined : newData =>
                        new Promise((resolve, reject) => {
                            let message = validateItem(newData, fieldsSpecification);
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

                            fetch(getBaseUrl('teams'), getPostOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    reject();
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                })
                                .then((team) => {
                                    if (team != null) {
                                        addTeam(convertNullValuesInObject(team, getTeamMapper()));
                                        notifyUsers('TEAM', team.id, team['usersIds']);
                                        resolve();
                                    }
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

                            let message = validateItem(newData, fieldsSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            fetch(getBaseUrl('teams'), getPutOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((team) => {
                                    if (team != null) {
                                        editTeam(convertNullValuesInObject(team, getTeamMapper()));
                                        if (!arraysEquals(newData, oldData, 'usersIds'))
                                            notifyUsers('TEAM', team.id, team['usersIds']);
                                        resolve();
                                    }
                                });
                        }),

                    onRowDelete: oldData =>
                        new Promise((resolve, reject) => {
                            setTimeout(() => {
                                let e = false;
                                fetch(getBaseUrl(`teams/${oldData.id}`), getDeleteOptions())
                                    .then(handleErrors)
                                    .catch(error => {
                                        e = true;
                                        if (error.includes('already used by items'))
                                            setMessageBox({
                                                open: true,
                                                severity: 'warning',
                                                title: 'Item can not be removed',
                                                message: error
                                            });
                                        else
                                            setMessageBox({
                                                open: true,
                                                severity: 'error',
                                                title: 'Error',
                                                message: error
                                            });
                                        reject();
                                    })
                                    .then(() => {
                                        if (!e) {
                                            removeTeam(oldData.id);
                                            notifyUsers('TEAM', oldData.id, []);
                                            notifyBuckets('TEAM', oldData.id, []);
                                            notifyGroups('TEAM', oldData.id, []);
                                            notifyViews('TEAM', oldData.id, []);
                                            resolve();
                                        }
                                    });

                            }, 100);
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </div>
    );
}
