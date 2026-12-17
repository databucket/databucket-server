import React, {useEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Typography
} from '@mui/material';
import {CheckCircleOutline, ErrorOutline} from '@mui/icons-material';
import {getBaseUrl} from "../../utils/UrlBuilder";
import {getGetOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import ViewGrid from "../utils/ViewGrid";

ScheduleRunsDialog.propTypes = {
    schedule: PropTypes.object,
    onClose: PropTypes.func.isRequired
};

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

/** The latest runs of a job, the newest first (Settings > Jobs > Executions). */
export default function ScheduleRunsDialog(props) {
    const {schedule} = props;
    const [runs, setRuns] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (schedule == null)
            return;
        setRuns(null);
        setError(null);
        fetch(getBaseUrl(`task-schedules/${schedule.id}/runs`), getGetOptions())
            .then(handleErrors)
            .then(setRuns)
            .catch(e => setError(String(e)));
    }, [schedule]);

    return (
        <Dialog open={schedule != null} onClose={props.onClose} fullWidth maxWidth='lg'>
            <DialogTitle>{`Executions of "${schedule != null ? schedule.name : ''}"`}</DialogTitle>
            <DialogContent dividers sx={{height: '50vh', p: 0}}>
                {error != null && <Typography color='error' sx={{p: 2}}>{error}</Typography>}
                {runs != null && runs.length === 0 &&
                    <Typography color='text.secondary' sx={{p: 2}}>The job hasn't run yet.</Typography>}
                {runs != null && runs.length > 0 &&
                    <ViewGrid columns={COLUMNS} data={runs} wrap maxHeight='100%'/>}
            </DialogContent>
            <DialogActions>
                <Button onClick={props.onClose} color='inherit'>Close</Button>
            </DialogActions>
        </Dialog>
    );
}
