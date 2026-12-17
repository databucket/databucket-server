import React, {useEffect, useState} from 'react';
import {Box, Typography} from '@mui/material';
import {CheckCircleOutline, ErrorOutline} from '@mui/icons-material';
import {getBaseUrl} from '../../utils/UrlBuilder';
import {getGetOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import ViewGrid from './ViewGrid';

export const StatusIcon = ({status}) => status === 'OK'
    ? <CheckCircleOutline fontSize='small' color='success'/>
    : status === 'ERROR' ? <ErrorOutline fontSize='small' color='error'/> : null;

// the status of a run as a column of ViewGrid
export const STATUS_COLUMN = {
    title: 'Status', field: 'status', width: 100, render: run =>
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5, height: '100%'}}>
            <StatusIcon status={run.status}/>{run.status}
        </Box>
};

const formatDuration = ms => ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;

const TRIGGERS = {SCHEDULE: 'Cron', MANUAL: 'Run', KEYWORD: 'Keyword'};

const COLUMNS = [
    {title: 'Started', field: 'startedAt', type: 'datetime', editable: 'never'},
    {title: 'Trigger', field: 'trigger', width: 100, lookup: TRIGGERS},
    {title: 'Run by', field: 'runAs'},
    STATUS_COLUMN,
    {title: 'Rows', field: 'count', type: 'numeric', width: 90, align: 'right'},
    {title: 'Duration', field: 'durationMs', type: 'numeric', width: 110, align: 'right', render: run => formatDuration(run.durationMs)},
    {title: 'Message', field: 'message', minWidth: 300, flex: 3}
];

/** The latest runs of a job, the newest first (a tab of Settings > Jobs); read again when the job has run. */
export default function JobExecutions({job}) {
    const [runs, setRuns] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        let shown = true;
        setError(null);
        fetch(getBaseUrl(`task-schedules/${job.id}/runs`), getGetOptions())
            .then(handleErrors)
            .then(result => shown && setRuns(result))
            .catch(e => shown && setError(String(e)));
        return () => {
            shown = false;
        };
    }, [job.id, job.lastRunAt]);

    if (error != null)
        return <Typography color='error' sx={{p: 3}}>{error}</Typography>;
    if (runs == null)
        return null;
    return runs.length === 0
        ? <Typography variant='body2' color='text.secondary' sx={{p: 3}}>The job hasn't run yet.</Typography>
        : <ViewGrid columns={COLUMNS} data={runs} wrap maxHeight='100%'/>;
}
