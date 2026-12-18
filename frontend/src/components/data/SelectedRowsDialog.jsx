import React, {useEffect, useState} from 'react';
import {Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography} from '@mui/material';

const TITLES = {delete: rows => `Delete ${rows}?`, tag: rows => `Set the tag of ${rows}`, release: rows => `Release ${rows}?`};
const VERBS = {delete: 'Delete', tag: 'Set tag', release: 'Release'};

const rowsText = count => `${count} ${count === 1 ? 'row' : 'rows'}`;

// Confirms an action on rows of the data table: {type: 'delete', 'tag' (chosen here) or 'release', rows, others}.
// others: those of the rows reserved by someone else [{id, owner}] (only BucketDataGrid gives them): the user is told and
// can leave them out. onConfirm(tagId, withOthers)
export default function SelectedRowsDialog({action, tags, onClose, onConfirm}) {

    const [tagId, setTagId] = useState('');

    useEffect(() => setTagId(''), [action]);

    if (action == null)
        return null;
    const {type, rows, others = []} = action;
    const count = rows.length;
    const isDelete = type === 'delete';
    const owners = [...new Set(others.map(other => other.owner))].join(', ');
    const othersText = count === 1 ? `Row ${others[0]?.id} is reserved by ${owners} and may be in use (e.g. by a test).`
        : `${others.length === count ? 'All these rows are' : others.length === 1 ? '1 of these rows is' : `${others.length} of these rows are`}`
            + ` reserved by ${owners} and may be in use (e.g. by a test).`;
    const disabled = type === 'tag' && tagId === '';
    const confirm = withOthers => onConfirm(type === 'tag' ? tagId : null, withOthers);

    return (
        <Dialog open onClose={onClose} maxWidth={others.length > 0 ? 'sm' : 'xs'} fullWidth>
            <DialogTitle>{TITLES[type](rowsText(count))}</DialogTitle>
            <DialogContent>
                {others.length > 0 && <Alert severity="warning" sx={{mb: 2}}>{othersText}</Alert>}
                {isDelete &&
                    <Typography>
                        {count === 1 ? 'The row and its history are deleted.' : 'The selected rows and their history are deleted.'} This can't be undone.
                    </Typography>}
                {type === 'tag' &&
                    <TextField select fullWidth variant="standard" label="Tag" value={tagId} autoFocus
                               onChange={e => setTagId(e.target.value)} sx={{mt: 1}}>
                        {[...tags].sort((a, b) => a.name.localeCompare(b.name)).map(tag =>
                            <MenuItem key={tag.id} value={tag.id}>{tag.name}</MenuItem>)}
                    </TextField>}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancel</Button>
                {others.length > 0 &&
                    <Button color="warning" disabled={disabled} onClick={() => confirm(true)}>
                        {count === 1 ? `${VERBS[type]} anyway` : `${VERBS[type]}: all ${count}`}
                    </Button>}
                {others.length < count &&
                    <Button variant="contained" color={isDelete ? 'error' : 'primary'} disabled={disabled}
                            onClick={() => confirm(false)}>
                        {others.length > 0 ? `${VERBS[type]}: only the other ${count - others.length}` : VERBS[type]}
                    </Button>}
            </DialogActions>
        </Dialog>
    );
}
