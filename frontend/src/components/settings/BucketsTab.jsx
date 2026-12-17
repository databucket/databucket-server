import React, {useContext, useEffect, useMemo, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {alpha, Box, LinearProgress, Typography} from "@mui/material";
import {
    getDeleteOptions,
    getPostOptions,
    getPutOptions
} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {
    arraysEquals,
    convertNullValuesInObject,
    getArrayLengthStr,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import {
    getColumnClass,
    getColumnDescription,
    getColumnGroups,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName,
    getAccessColumns
} from "../utils/StandardColumns";
import BucketsContext from "../../context/buckets/BucketsContext";
import GroupsContext from "../../context/groups/GroupsContext";
import SelectIconDialog from "../dialogs/SelectIconDialog";
import RolesContext from "../../context/roles/RolesContext";
import UsersContext from "../../context/users/UsersContext";
import {getBucketMapper} from "../../utils/NullValueMappers";
import ConfirmRemovingDialog from "../utils/ConfirmRemovingDialog";
import ClassesContext from "../../context/classes/ClassesContext";
import TeamsContext from "../../context/teams/TeamsContext";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SvgContext from "../../context/svgs/SvgContext";
import StyledIcon from "../utils/StyledIcon";
import EditIndexedPropertiesDialog from "../dialogs/EditIndexedPropertiesDialog";
import SettingsGrid from "../utils/SettingsGrid";

const EditComponent = props => <SelectIconDialog icon={props.value} onChange={props.onChange}/>;

export default function BucketsTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const [confirmRemove, setConfirmRemove] = useState({open: false, id: 0, name: ''});
    // the name of the bucket whose indexes are being built: saving it waits for CREATE/DROP INDEX CONCURRENTLY
    const [buildingIndexes, setBuildingIndexes] = useState(null);
    const rolesContext = useContext(RolesContext);
    const {roles, fetchRoles} = rolesContext;
    const usersContext = useContext(UsersContext);
    const {users, fetchUsers, notifyUsers} = usersContext;
    const groupContext = useContext(GroupsContext);
    const {groups, fetchGroups, notifyGroups} = groupContext;
    const bucketsContext = useContext(BucketsContext);
    const {buckets, fetchBuckets, addBucket, editBucket, removeBucket} = bucketsContext;
    const classesContext = useContext(ClassesContext);
    const {classes, fetchClasses, classesLookup} = classesContext;
    const teamsContext = useContext(TeamsContext);
    const {teams, fetchTeams} = teamsContext;
    const svgContext = useContext(SvgContext);
    const {svgs, fetchSvgs} = svgContext;
    const changeableFields = ['name', 'icon', 'history', 'protectedData', 'overviewVisible', 'historyLimit', 'indexedProperties', 'description', 'groupsIds', 'usersIds', 'classId', 'roleId', 'teamsIds'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']}
    };

    useEffect(() => {
        if (roles == null)
            fetchRoles();
    }, [roles]);

    useEffect(() => {
        if (groups == null)
            fetchGroups();
    }, [groups]);

    useEffect(() => {
        if (users == null)
            fetchUsers();
    }, [users]);

    useEffect(() => {
        if (buckets == null)
            fetchBuckets();
    }, [buckets]);

    useEffect(() => {
        if (classes == null)
            fetchClasses();
    }, [classes]);

    useEffect(() => {
        if (teams == null)
            fetchTeams();
    }, [teams]);

    useEffect(() => {
        if (svgs == null)
            fetchSvgs();
    }, [svgs]);
    const onRemove = (remove) => {
        if (remove) {
            let e = false;
            fetch(getBaseUrl(`buckets/${confirmRemove.id}`), getDeleteOptions())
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
                        setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                })
                .then(() => {
                    if (!e) {
                        removeBucket(confirmRemove.id);
                        notifyGroups('BUCKET', confirmRemove.id, []);
                        notifyUsers('BUCKET', confirmRemove.id, []);
                    }
                });
        }

        setConfirmRemove({open: false, id: 0, name: ''});
    }


    const tableColumns = useMemo(() => [
        {
            title: 'Icon',
            width: 80,
            sorting: false,
            field: 'icon',
            searchable: false,
            filtering: false,
            initialEditValue: {"name": "trip_origin", "color": null, "svg": null},
            render: rowData => <StyledIcon iconName={rowData.icon.name}
                                           iconColor={rowData.icon.color}
                                           iconSvg={rowData.icon.svg}/>,
            editComponent: EditComponent
        },
        getColumnName("20%"),
        getColumnDescription("20%"),
        getColumnClass(classesLookup ?? {}, 'The class with the properties of the data. The tags, tasks and views of the class are also in the bucket.'),
        getColumnGroups(groups, 'The groups the bucket is shown in.'),
        {title: 'Protected',
            tooltip: 'Everyone but the admins sees and changes only the rows reserved by themselves.',
            field: 'protectedData', type: 'boolean'},
        {title: 'History',
            tooltip: 'Every change of the data rows is kept, with its time and author.',
            field: 'history', type: 'boolean'},
        // the latest history entries kept for each data row, older ones are removed every night; empty: no limit
        {title: 'History limit',
            tooltip: "The latest history entries kept for each data row; older ones are removed every night (the entry of the creation of the row stays). Empty: no limit.",
            field: 'historyLimit', type: 'numeric', editPlaceholder: 'No limit',
            render: rowData => rowData.historyLimit == null || rowData.historyLimit === '' ? 'No limit' : rowData.historyLimit,
            validate: rowData => ({
                isValid: rowData.historyLimit == null || rowData.historyLimit === '' || rowData.historyLimit >= 1,
                helperText: 'At least 1, or empty for no limit'
            })},
        // a database index for each, so that rules on them are fast in a big bucket
        {title: 'Indexed properties',
            tooltip: "Properties with a database index, so that rules on them are fast in a big bucket (at most 5).",
            field: 'indexedProperties', filtering: false, searchable: false, sorting: false,
            render: rowData => getArrayLengthStr(rowData.indexedProperties),
            editComponent: props => <EditIndexedPropertiesDialog rowData={props.rowData}
                                                                 classes={classes != null ? classes : []}
                                                                 onChange={props.onChange}/>},
        // listed on the Overview page also for users without access, who can ask for it
        {title: 'In Overview',
            tooltip: 'Listed in the Overview also for users without access, who can ask for it there.',
            field: 'overviewVisible', type: 'boolean', initialEditValue: true},
        ...getAccessColumns(users, roles, teams),
        // getColumnCreatedBy(),
        // getColumnCreatedAt(),
        getColumnModifiedBy(),
        getColumnModifiedAt()
    ], [classes, classesLookup, groups, users, roles, teams]);

    return (
        <div style={{position: 'relative'}}>
            {/* over the table, until the bucket is saved */}
            {buildingIndexes != null &&
                <Box sx={{position: 'absolute', inset: 0, zIndex: 20,
                    backgroundColor: theme => alpha(theme.palette.background.default, 0.7)}}>
                    <LinearProgress color='secondary'/>
                    <Typography variant='body1' align='center'
                                sx={{position: 'absolute', top: 'calc(50% + 40px)', left: 0, right: 0}}>
                        {`Building the indexes of ${buildingIndexes}...`}
                    </Typography>
                </Box>}
            <SettingsGrid
                title='Buckets'
                tableKey={getProjectTableKey('settings-buckets')}
                columns={tableColumns}
                data={buckets}
                height='100vh'
                onRefresh={() => fetchBuckets()}
                editable={{
                    onRowAdd: newData =>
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

                            fetch(getBaseUrl('buckets'), getPostOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    reject();
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                })
                                .then((bucket) => {
                                    if (bucket != null) {
                                        addBucket(convertNullValuesInObject(bucket, getBucketMapper()));
                                        notifyGroups('BUCKET', bucket.id, bucket['groupsIds']);
                                        notifyUsers('BUCKET', bucket.id, bucket['usersIds']);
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

                            const indexesChanged = JSON.stringify(newData.indexedProperties || [])
                                !== JSON.stringify(oldData.indexedProperties || []);
                            if (indexesChanged)
                                setBuildingIndexes(newData.name);

                            fetch(getBaseUrl('buckets'), getPutOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .finally(() => setBuildingIndexes(null))
                                .then((bucket) => {
                                    if (bucket != null) {
                                        editBucket(convertNullValuesInObject(bucket, getBucketMapper()));
                                        if (!arraysEquals(newData, oldData, 'groupsIds'))
                                            notifyGroups('BUCKET', bucket.id, bucket['groupsIds']);
                                        if (!arraysEquals(newData, oldData, 'usersIds'))
                                            notifyUsers('BUCKET', bucket.id, bucket['usersIds']);
                                        resolve();
                                    }
                                });
                        }),

                    onRowDelete: oldData =>
                        new Promise((resolve) => {
                            setConfirmRemove({open: true, id: oldData.id, name: oldData.name});
                            resolve();
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
            <ConfirmRemovingDialog
                open={confirmRemove.open}
                name={confirmRemove.name}
                message={'Remove bucket:'}
                onClose={(remove) => onRemove(remove)}
            />
        </div>
    )
}
