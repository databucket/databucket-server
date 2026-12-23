import React, {useCallback, useContext, useEffect, useState} from "react";
import {Autocomplete, Box, TextField} from "@mui/material";
import {PlayArrow, PlaylistPlay} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getGetOptions, getPostOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getClassById} from "../../utils/JsonHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";
import BucketsContext from "../../context/buckets/BucketsContext";
import TasksContext from "../../context/tasks/TasksContext";
import ClassesContext from "../../context/classes/ClassesContext";
import TagsContext from "../../context/tags/TagsContext";
import UsersContext from "../../context/users/UsersContext";
import EnumsContext from "../../context/enums/EnumsContext";
import RunKeywordDialog from "../dialogs/RunKeywordDialog";
import {getBucketTags} from "../data/BucketDataTableHelper";
import MasterDetail from "../utils/MasterDetail";
import JobRules, {countRules, ownProperties, rulesProblem} from "../utils/JobRules";
import JobExecutions, {StatusIcon} from "../utils/JobExecutions";
import {inputSx, toOptions} from "../utils/DetailFields";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD, OwnProperties, propertiesCount, useProperties} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const browserTimeZone = () => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch (e) {
        return 'UTC';
    }
};

const FIELDS = ['name', 'description', 'taskId', 'bucketId', 'rules', 'properties', 'cron', 'keyword', 'timeZone', 'enabled'];
const EMPTY = {
    name: '', description: '', taskId: null, bucketId: null, rules: null, properties: null, cron: '', keyword: '',
    timeZone: browserTimeZone(), enabled: true
};

const formatDate = value => value != null ? new Date(value).toLocaleString() : '';

// the keywords of the jobs, each once (ignoring case), sorted
const keywordsOf = jobs => {
    const byLower = new Map();
    (jobs || []).forEach(job => {
        if (job.keyword && !byLower.has(job.keyword.toLowerCase()))
            byLower.set(job.keyword.toLowerCase(), job.keyword);
    });
    return [...byLower.values()].sort((a, b) => a.localeCompare(b));
};

const LastRun = ({job}) => (
    <>
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5}}>
            <StatusIcon status={job.lastStatus}/>
            {formatDate(job.lastRunAt)}{job.lastCount != null ? ` (${job.lastCount})` : ''}
        </Box>
        {job.lastMessage}
    </>
);

const RulesTab = ({bucket, dataClass, tags, ...props}) => {
    const properties = useProperties(props.item.properties, dataClass);
    const [bucketTags] = useState(() => bucket != null ? getBucketTags(bucket, tags) : []);
    return <JobRules {...props} properties={properties} tags={bucketTags}/>;
};

/**
 * Jobs: a saved task run on a bucket by cron (as the admin who saved the job: Cron runs as), by its keyword (all the
 * jobs of the keyword, as the caller) or by Run (as the caller). No cron and no keyword: only Run. Saving checks the
 * job as it will run (the task of the bucket, the rules, the access) on the server.
 */
export default function JobsTab() {

    const [jobs, setJobs] = useState(null);
    const [keywordOpen, setKeywordOpen] = useState(false);
    const {buckets, fetchBuckets} = useContext(BucketsContext);
    const {tasks, fetchTasks} = useContext(TasksContext);
    const {classes, fetchClasses} = useContext(ClassesContext);
    const {tags, fetchTags} = useContext(TagsContext);
    const {users, fetchUsers} = useContext(UsersContext);
    const {enums, fetchEnums} = useContext(EnumsContext);
    useLoaded(buckets, fetchBuckets);
    useLoaded(tasks, fetchTasks);
    useLoaded(classes, fetchClasses);
    useLoaded(tags, fetchTags);
    useLoaded(users, fetchUsers);
    useLoaded(enums, fetchEnums);

    const replace = job => setJobs(current => current.map(item => item.id === job.id ? job : item));

    const {save, remove, refused, showMessage, messageBox} = useItemRequests({
        path: 'task-schedules', fields: FIELDS,
        onAdded: job => setJobs(current => [...(current ?? []), job]),
        onEdited: replace,
        onRemoved: id => setJobs(current => current.filter(item => item.id !== id))
    });

    const fetchJobs = useCallback(() => {
        fetch(getBaseUrl('task-schedules'), getGetOptions())
            .then(handleErrors)
            .then(setJobs)
            .catch(error => refused(error).catch(() => undefined));
    }, []);

    useEffect(() => {
        fetchJobs();
    }, [fetchJobs]);

    const runNow = ({id}) => fetch(getBaseUrl(`task-schedules/${id}/run`), getPostOptions({}))
        .then(handleErrors)
        .then(job => {
            replace(job);
            const ok = job.lastStatus === 'OK';
            showMessage(ok ? 'success' : 'error', ok ? `"${job.name}" has run` : `"${job.name}" failed`, job.lastMessage);
        })
        .catch(refused);

    const bucketOf = job => (buckets ?? []).find(({id}) => id === job.bucketId);
    const classOf = job => getClassById(classes, bucketOf(job)?.classId);
    const loaded = [buckets, classes, tags, users, enums].every(list => list != null);

    const details = [
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Task', field: 'taskId', type: 'select', required: true, options: toOptions(tasks), page: 'tasks'},
        {title: 'Bucket', field: 'bucketId', type: 'select', required: true, options: toOptions(buckets), page: 'buckets'},
        {title: 'Cron', field: 'cron', placeholder: '0 2 * * *', help: 'Minute hour day month weekday. Empty: no cron.'},
        {title: 'Time zone', field: 'timeZone', help: 'Of the cron.'},
        {title: 'Enabled', field: 'enabled', type: 'boolean', help: 'The cron runs the job. Run and the keyword work also without it.'},
        {
            title: 'Keyword', field: 'keyword', help: 'All the jobs of a keyword can be run at once.',
            edit: ({value, onChange, readOnly}) =>
                <Autocomplete
                    readOnly={readOnly} fullWidth size="small" freeSolo options={keywordsOf(jobs)} inputValue={value || ''}
                    onInputChange={(event, text) => event != null && onChange(text)}
                    renderInput={params => <TextField {...params} placeholder={readOnly ? '–' : 'DEV cleaning'}
                                                      InputProps={{...params.InputProps, sx: inputSx(readOnly)}}
                                                      inputProps={{...params.inputProps, 'aria-label': 'Keyword'}}/>}
                />
        },
        {title: 'Cron runs as', field: 'runAs', editable: false, existing: true, help: 'Who saved the job last.'},
        {title: 'Next run', field: 'nextRunAt', editable: false, existing: true, render: job => formatDate(job.nextRunAt)},
        {title: 'Last run', field: 'lastRunAt', editable: false, existing: true,
            render: job => job.lastRunAt != null && <LastRun job={job}/>}
    ];

    return (
        <>
            <MasterDetail
                title="Jobs"
                help="A job runs a task on a bucket without anyone clicking: on a schedule (cron), or together with other jobs by a keyword, for example before a test run. It can also be run by hand."
                itemName="job"
                tableKey={getProjectTableKey('settings-schedules')}
                data={jobs}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="rules"
                split={['details', 'rules']}
                tabs={[
                    detailsTab(details),
                    {
                        key: 'rules', label: 'Rules',
                        count: job => countRules(job.rules),
                        problem: rulesProblem,
                        render: props => loaded &&
                            <RulesTab {...props} bucket={bucketOf(props.item)} dataClass={classOf(props.item)} tags={tags}
                                      users={users} enums={enums}/>
                    },
                    {
                        key: 'properties', label: 'Properties',
                        count: job => propertiesCount(job.properties, classOf(job)),
                        render: ({item, editing, change}) =>
                            <OwnProperties properties={item.properties} dataClass={classOf(item)} editing={editing}
                                           onChange={properties => change({properties: ownProperties(properties, classOf(item))})}/>
                    },
                    {
                        key: 'executions', label: 'Executions', existing: true,
                        render: ({item}) => <JobExecutions job={item}/>
                    }
                ]}
                rowActions={[{title: 'Run', icon: PlayArrow, onClick: runNow}]}
                toolbarActions={[{title: 'Run keyword', icon: PlaylistPlay, onClick: () => setKeywordOpen(true)}]}
                onRefresh={() => [fetchJobs, fetchTasks, fetchBuckets, fetchClasses, fetchTags].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            <RunKeywordDialog open={keywordOpen} keywords={keywordsOf(jobs)}
                              onClose={() => setKeywordOpen(false)} onRun={fetchJobs}/>
            {messageBox}
        </>
    );
}
