import React, {useContext, useState} from "react";
import {useNavigate} from "react-router-dom";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import DataIcon from "../common/BucketsIcon";
import {getProjectDataPath} from "../../route/AppRouter";
import {alpha, Box, LinearProgress, Typography} from "@mui/material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import BucketsContext from "../../context/buckets/BucketsContext";
import GroupsContext from "../../context/groups/GroupsContext";
import RolesContext from "../../context/roles/RolesContext";
import UsersContext from "../../context/users/UsersContext";
import ClassesContext from "../../context/classes/ClassesContext";
import TeamsContext from "../../context/teams/TeamsContext";
import SelectIconDialog from "../dialogs/SelectIconDialog";
import {getBucketMapper} from "../../utils/NullValueMappers";
import {getClassById} from "../../utils/JsonHelper";
import ConfirmRemovingDialog from "../utils/ConfirmRemovingDialog";
import MasterDetail from "../utils/MasterDetail";
import IndexedProperties from "../utils/IndexedProperties";
import {accessTab, BUCKET_COLUMNS, GROUP_COLUMNS, linkedTab} from "../utils/LinkedItems";
import {toOptions} from "../utils/DetailFields";
import {copyName, DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'icon', 'description', 'classId', 'protectedData', 'history', 'historyLimit', 'overviewVisible', 'groupsIds',
    'indexedProperties', 'usersIds', 'roleId', 'teamsIds'];
const EMPTY = {
    name: '', icon: {name: 'trip_origin', color: null, svg: null}, protectedData: false, history: false, historyLimit: null,
    overviewVisible: true, ...getBucketMapper()
};
const COLUMNS = BUCKET_COLUMNS.slice(0, 2);
const SEARCH_COLUMNS = [{field: 'name'}, {field: 'description'}];

const indexesOf = bucket => JSON.stringify(bucket?.indexedProperties ?? []);

export default function BucketsTab() {

    const navigate = useNavigate();
    // the bucket to delete and what to do with the answer: {bucket, resolve, reject}
    const [removed, setRemoved] = useState(null);
    // the name of the bucket whose indexes are being built: saving it waits for CREATE/DROP INDEX CONCURRENTLY
    const [buildingIndexes, setBuildingIndexes] = useState(null);
    const {roles, fetchRoles} = useContext(RolesContext);
    const {users, fetchUsers} = useContext(UsersContext);
    const {groups, fetchGroups, notifyGroups} = useContext(GroupsContext);
    const {buckets, fetchBuckets, addBucket, editBucket, removeBucket} = useContext(BucketsContext);
    const {classes, fetchClasses} = useContext(ClassesContext);
    const {teams, fetchTeams} = useContext(TeamsContext);
    useLoaded(roles, fetchRoles);
    useLoaded(users, fetchUsers);
    useLoaded(groups, fetchGroups);
    useLoaded(buckets, fetchBuckets);
    useLoaded(classes, fetchClasses);
    useLoaded(teams, fetchTeams);

    const {save, remove, duplicate, messageBox} = useItemRequests({
        path: 'buckets', fields: FIELDS, getMapper: getBucketMapper,
        onAdded: bucket => {
            addBucket(bucket);
            notifyGroups('BUCKET', bucket.id, bucket.groupsIds);
        },
        onEdited: bucket => {
            editBucket(bucket);
            notifyGroups('BUCKET', bucket.id, bucket.groupsIds);
        },
        onRemoved: id => {
            removeBucket(id);
            notifyGroups('BUCKET', id, []);
        }
    });

    const saveBucket = (draft, original) => {
        if (original != null && indexesOf(draft) !== indexesOf(original))
            setBuildingIndexes(draft.name);
        return save(draft, original).finally(() => setBuildingIndexes(null));
    };

    // the settings of the bucket (groups, access, indexes...), without its data
    const duplicateBucket = bucket => duplicate({...bucket, name: copyName(bucket.name, (buckets ?? []).map(({name}) => name),
        30, bucket.name.includes(' ') ? ' ' : '-')});

    // the name of the bucket has to be typed: its data goes too
    const askAndRemove = bucket => new Promise((resolve, reject) => setRemoved({bucket, resolve, reject}));
    const onAnswer = confirmed => {
        if (confirmed)
            remove(removed.bucket).then(removed.resolve, removed.reject);
        else
            removed.reject();
        setRemoved(null);
    };

    const details = [
        {title: 'Icon', field: 'icon', edit: ({value, onChange, readOnly}) =>
            <SelectIconDialog icon={value} onChange={onChange} readOnly={readOnly}/>},
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Class', field: 'classId', type: 'select', emptyValue: 'none', options: toOptions(classes), page: 'classes',
            help: 'The class with the properties of the data. The tags, tasks and views of the class are also in the bucket.'},
        {title: 'Protected', field: 'protectedData', type: 'boolean',
            help: 'Everyone but the admins sees and changes only the rows reserved by themselves.'},
        {title: 'History', field: 'history', type: 'boolean',
            help: 'Every change of the data rows is kept, with its time and author.'},
        {title: 'History limit', field: 'historyLimit', type: 'number', min: 1, placeholder: 'No limit', emptyText: 'No limit',
            help: 'The latest history entries kept for each data row; older ones are removed every night (the entry of the'
                + ' creation of the row stays). Empty: no limit.'},
        {title: 'In Overview', field: 'overviewVisible', type: 'boolean',
            help: 'Listed in the Overview also for users without access, who can ask for it there.'}
    ];

    return (
        <div style={{position: 'relative'}}>
            {/* over the page, until the bucket is saved */}
            {buildingIndexes != null &&
                <Box sx={{position: 'absolute', inset: 0, zIndex: 20,
                    backgroundColor: theme => alpha(theme.palette.background.default, 0.7)}}>
                    <LinearProgress color='secondary'/>
                    <Typography variant='body1' align='center'
                                sx={{position: 'absolute', top: 'calc(50% + 40px)', left: 0, right: 0}}>
                        {`Building the indexes of ${buildingIndexes}...`}
                    </Typography>
                </Box>}
            <MasterDetail
                title="Buckets"
                help="A bucket stores the test data: rows of JSON properties, if needed with the history of their changes. Here you set how it looks, who has access to it and how it works."
                itemName="bucket"
                tableKey={getProjectTableKey('settings-buckets')}
                columns={COLUMNS}
                searchColumns={SEARCH_COLUMNS}
                data={buckets}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="groupsIds"
                split={['details', 'groupsIds']}
                tabs={[
                    detailsTab(details),
                    linkedTab({field: 'groupsIds', label: 'Groups', page: 'groups', columns: GROUP_COLUMNS, data: groups,
                        emptyText: 'The bucket is in no group.'}),
                    accessTab({users, roles, teams}),
                    {
                        key: 'indexes', label: 'Indexes',
                        count: bucket => (bucket.indexedProperties ?? []).length,
                        render: props => classes != null &&
                            <IndexedProperties {...props} dataClass={getClassById(classes, props.item.classId)}/>
                    }
                ]}
                onRefresh={() => [fetchBuckets, fetchGroups, fetchClasses, fetchUsers, fetchTeams].forEach(read => read())}
                onSave={saveBucket}
                onDelete={askAndRemove}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicateBucket},
                    // its table in the data (the changes of the draft are asked about first)
                    {title: 'Open data', icon: DataIcon, onClick: bucket => navigate(`${getProjectDataPath()}/bucket/${encodeURIComponent(bucket.name)}`)}]}
                ownQuestion
            />
            {messageBox}
            {/* a new one each time: the typed name isn't kept */}
            {removed != null &&
                <ConfirmRemovingDialog open name={removed.bucket.name} message='Remove bucket:' onClose={onAnswer}/>}
        </div>
    );
}
