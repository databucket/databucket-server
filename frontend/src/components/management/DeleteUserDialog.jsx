import React, {useState} from 'react';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    OutlinedInput,
    Typography
} from '@mui/material';
import {getDeleteOptions} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";

/**
 * Deletes a user (soft delete) after the user name is typed, as in ResetPasswordDialog.
 * props: open, user ({id, username}), onClose(), onDeleted(user)
 */
export default function DeleteUserDialog(props) {
    const [confirmedUserName, setConfirmedUserName] = useState('');
    const [error, setError] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const username = props.user?.username;

    const handleClose = () => {
        setConfirmedUserName('');
        setError(null);
        props.onClose();
    }

    const deleteUser = () => {
        setDeleting(true);
        setError(null);
        fetch(getBaseUrl(`manage/users/${props.user.id}`), getDeleteOptions())
            .then(handleErrors)
            .then(() => {
                const user = props.user;
                handleClose();
                props.onDeleted(user);
            })
            .catch(e => setError(String(e)))
            .finally(() => setDeleting(false));
    }

    return (
        <Dialog
            open={props.open}
            onClose={handleClose}
            aria-labelledby="delete-user-dialog-title"
            // the same width as ResetPasswordDialog
            fullWidth
            maxWidth="xs"
        >
            <DialogTitle id="delete-user-dialog-title">{'Delete user'}</DialogTitle>
            <DialogContent dividers>
                <Typography style={{display: 'inline-block', marginRight: '5px'}}>{'Delete the user'}</Typography>
                <Typography style={{display: 'inline-block'}} color={'secondary'}>{username}</Typography>
                <Typography style={{marginTop: '10px'}}>
                    {'The user can no longer sign in and loses the projects, teams and access to buckets, views and groups; the email is removed. ' +
                        'The name stays taken, so the history and the audit still show it.'}
                </Typography>

                <Typography style={{marginTop: '20px', marginBottom: '4px'}}>{'Please type the user name to confirm.'}</Typography>
                <FormControl variant="outlined" fullWidth={true}>
                    <OutlinedInput
                        value={confirmedUserName}
                        onChange={e => setConfirmedUserName(e.target.value)}
                        inputProps={{'aria-label': 'user name'}}
                        autoFocus
                    />
                </FormControl>

                {error != null &&
                    <Alert severity="warning" sx={{mt: 2, whiteSpace: 'pre-line'}}>{error}</Alert>}
            </DialogContent>
            <DialogActions>
                <Button variant="contained" color="secondary" onClick={deleteUser}
                        disabled={deleting || username == null || confirmedUserName !== username}>
                    Delete
                </Button>
                <Button onClick={handleClose} color="primary">
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}
