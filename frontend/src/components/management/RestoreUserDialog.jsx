import React, {useState} from 'react';
import {Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography} from '@mui/material';
import {getPostOptions} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";

/**
 * Shown when a new user gets the name of a deleted user: restores that user with the values entered in the new row
 * (POST manage/users?restore=true).
 * props: open, user (the values of the new row), onRestored(user), onCancel()
 */
export default function RestoreUserDialog(props) {
    const [error, setError] = useState(null);
    const [restoring, setRestoring] = useState(false);
    const username = props.user?.username;

    const close = callback => {
        setError(null);
        callback();
    }

    const restoreUser = () => {
        setRestoring(true);
        setError(null);
        fetch(getBaseUrl('manage/users?restore=true'), getPostOptions(props.user))
            .then(handleErrors)
            .then(user => close(() => props.onRestored(user)))
            .catch(e => setError(String(e)))
            .finally(() => setRestoring(false));
    }

    return (
        <Dialog
            open={props.open}
            onClose={() => close(props.onCancel)}
            aria-labelledby="restore-user-dialog-title"
            // the same width as DeleteUserDialog
            fullWidth
            maxWidth="xs"
        >
            <DialogTitle id="restore-user-dialog-title">{'Restore user'}</DialogTitle>
            <DialogContent dividers>
                <Typography style={{display: 'inline-block', marginRight: '5px'}}>{'The user'}</Typography>
                <Typography style={{display: 'inline-block', marginRight: '5px'}} color={'secondary'}>{username}</Typography>
                <Typography style={{display: 'inline-block'}}>{'was deleted.'}</Typography>
                <Typography style={{marginTop: '10px'}}>
                    {'Restore it with the values you entered? Its history and audit stay with it. ' +
                        'Set a new password with Reset password, as for a new user.'}
                </Typography>

                {error != null &&
                    <Alert severity="warning" sx={{mt: 2, whiteSpace: 'pre-line'}}>{error}</Alert>}
            </DialogContent>
            <DialogActions>
                <Button variant="contained" color="secondary" onClick={restoreUser} disabled={restoring}>
                    Restore
                </Button>
                <Button onClick={() => close(props.onCancel)} color="primary">
                    Cancel
                </Button>
            </DialogActions>
        </Dialog>
    );
}
