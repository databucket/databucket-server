import React, {useEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {
    Autocomplete,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    TextField,
    Typography
} from '@mui/material';
import {getBaseUrl} from "../../utils/UrlBuilder";
import {getPostOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {STATUS_COLUMN} from "../utils/JobExecutions";
import ViewGrid from "../utils/ViewGrid";

RunKeywordDialog.propTypes = {
    open: PropTypes.bool.isRequired,
    keywords: PropTypes.array.isRequired,
    onClose: PropTypes.func.isRequired,
    onRun: PropTypes.func
};

const COLUMNS = [
    {title: 'Job', field: 'name'},
    {title: 'Task', field: 'task'},
    {title: 'Bucket', field: 'bucket'},
    STATUS_COLUMN,
    {title: 'Rows', field: 'count', type: 'numeric', width: 90, align: 'right'},
    {title: 'Message', field: 'message', minWidth: 300, flex: 3}
];

/**
 * Runs the jobs of a keyword (Settings > Jobs > Run keyword): Preview counts the rows each job would run on, Run runs
 * them one after another by id, as the signed-in user.
 */
export default function RunKeywordDialog(props) {
    const {open, keywords} = props;
    const [keyword, setKeyword] = useState('');
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    // only when opened: the jobs are fetched again after a run (new keywords), which must not clear the result
    useEffect(() => {
        if (open) {
            setResult(null);
            setError(null);
            setKeyword(current => current !== '' ? current : (keywords.length === 1 ? keywords[0] : ''));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const call = preview => {
        setBusy(true);
        setError(null);
        fetch(getBaseUrl(`task-schedules/run${preview ? '?preview=true' : ''}`), getPostOptions({keyword}))
            .then(handleErrors)
            .then(response => {
                setResult(response);
                if (!preview && props.onRun)
                    props.onRun();
            })
            .catch(e => {
                setResult(null);
                setError(String(e));
            })
            .finally(() => setBusy(false));
    };

    const blank = keyword.trim() === '';

    return (
        <Dialog open={open} onClose={props.onClose} fullWidth maxWidth='lg'>
            <DialogTitle>Run the jobs of a keyword</DialogTitle>
            <DialogContent dividers sx={{height: '50vh', display: 'flex', flexDirection: 'column', gap: 2}}>
                <Autocomplete
                    freeSolo
                    options={keywords}
                    inputValue={keyword}
                    onInputChange={(event, value) => {
                        setKeyword(value || '');
                        setResult(null);
                    }}
                    renderInput={params => <TextField {...params} label='Keyword' variant='standard' autoFocus/>}
                />
                <Typography variant='body2' color='text.secondary'>
                    The jobs run one after another (by id) as you, also the disabled ones. A failed job doesn't stop
                    the others. Preview first: it only counts the rows.
                </Typography>
                {error != null && <Typography color='error'>{error}</Typography>}
                {result != null &&
                    <Box sx={{flex: 1, minHeight: 120, display: 'flex', flexDirection: 'column'}}>
                        <Typography variant='subtitle2' sx={{mb: 1}}>
                            {result.preview ? 'Preview' : 'Done'}: {result.ok} OK, {result.errors} failed
                        </Typography>
                        <Box sx={{flex: 1, minHeight: 0}}>
                            <ViewGrid columns={COLUMNS} data={result.jobs} wrap maxHeight='100%'/>
                        </Box>
                    </Box>}
            </DialogContent>
            <DialogActions>
                <Button onClick={props.onClose} color='inherit'>Close</Button>
                <Button onClick={() => call(true)} disabled={blank || busy}>Preview</Button>
                <Button onClick={() => call(false)} disabled={blank || busy} variant='contained'>Run</Button>
            </DialogActions>
        </Dialog>
    );
}
