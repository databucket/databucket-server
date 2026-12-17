import React, {useEffect, useState} from 'react';
import {
    Alert,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    IconButton,
    InputAdornment,
    OutlinedInput,
    Tooltip,
    Typography
} from '@mui/material';
import {FileCopy as CopyIcon} from "@mui/icons-material";
import {getPostOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";
import {useCheckColor} from "../utils/SettingsGrid";

// without those that look alike (0 O, 1 l I): the password may be typed from a note
const CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const LENGTH = 16;

// it may stay for good, so not from Math.random()
const generatePassword = () => {
    // the bytes over the last whole multiple would make the first characters more frequent
    const limit = 256 - 256 % CHARACTERS.length;
    let password = '';
    while (password.length < LENGTH)
        password += [...crypto.getRandomValues(new Uint8Array(LENGTH))].filter(byte => byte < limit)
            .map(byte => CHARACTERS[byte % CHARACTERS.length]).join('');
    return password.slice(0, LENGTH);
};

/**
 * Sets a random password of a user after the user name is typed, as in DeleteUserDialog, and shows it once.
 * props: open, username, forceChange (is a change at the next sign-in proposed), onClose()
 */
export default function ResetPasswordDialog({open, username, forceChange, onClose}) {
    const checkColor = useCheckColor();
    const [confirmedUserName, setConfirmedUserName] = useState('');
    const [changePassword, setChangePassword] = useState(true);
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState(null);
    const [resetting, setResetting] = useState(false);
    const done = password !== '';

    // nothing is left of the user before
    useEffect(() => {
        if (open) {
            setConfirmedUserName('');
            setChangePassword(forceChange);
            setPassword('');
            setMessage(null);
        }
    }, [open]);

    const resetPassword = () => {
        const newPassword = generatePassword();
        setResetting(true);
        setMessage(null);
        fetch(getBaseUrl('manage/users/password/reset'), getPostOptions({username, password: newPassword, changePassword}))
            .then(handleErrors)
            // the password is shown only after the server has saved it
            .then(() => {
                setPassword(newPassword);
                setMessage({severity: 'success', text: 'The password has been reset. It is shown only now: copy it and share it securely.'});
            })
            .catch(error => setMessage({severity: 'error', text: String(error)}))
            .finally(() => setResetting(false));
    };

    const copyPassword = async () => {
        try {
            await navigator.clipboard.writeText(password);
            setMessage({severity: 'success', text: 'The password has been copied.'});
        } catch (error) {
            setMessage({severity: 'error', text: 'Copying has failed. Select the password and copy it.'});
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            aria-labelledby="reset-password-dialog-title"
            // the same width as DeleteUserDialog
            fullWidth
            maxWidth="xs"
        >
            <DialogTitle id="reset-password-dialog-title">{'Reset password'}</DialogTitle>
            <DialogContent dividers>
                <Typography style={{display: 'inline-block', marginRight: '5px'}}>{'Reset password for the user'}</Typography>
                <Typography style={{display: 'inline-block'}} color={'secondary'}>{username}</Typography>
                <Typography>{'The new password will be randomly generated.'}</Typography>

                <FormControlLabel
                    sx={{mt: 1}}
                    control={<Checkbox size="small" color={checkColor} checked={changePassword} disabled={done || resetting}
                                       onChange={event => setChangePassword(event.target.checked)}/>}
                    label="The user has to change it at the next sign-in"
                />
                {!changePassword &&
                    <Typography variant="caption" component="div" color="text.secondary">
                        {'The password stays valid until it is changed. It suits the accounts of scripts and AI agents.'}
                    </Typography>}

                <Typography style={{marginTop: '15px', marginBottom: '4px'}}>{'Please type the user name to confirm.'}</Typography>
                <FormControl variant="outlined" fullWidth={true}>
                    <OutlinedInput
                        value={confirmedUserName}
                        onChange={event => setConfirmedUserName(event.target.value)}
                        inputProps={{'aria-label': 'user name'}}
                        disabled={done}
                        autoFocus
                    />
                </FormControl>

                {done && <>
                    <Typography style={{marginTop: '15px', marginBottom: '4px'}}>{'New password'}</Typography>
                    <FormControl variant="outlined" fullWidth={true}>
                        <OutlinedInput
                            value={password}
                            readOnly
                            inputProps={{'aria-label': 'new password'}}
                            sx={{fontFamily: 'monospace'}}
                            endAdornment={<InputAdornment position="end">
                                <Tooltip title="Copy">
                                    <IconButton aria-label="Copy the password" onClick={copyPassword} edge="end" size="large">
                                        <CopyIcon/>
                                    </IconButton>
                                </Tooltip>
                            </InputAdornment>}
                        />
                    </FormControl>
                </>}

                {message != null && <Alert severity={message.severity} sx={{mt: 2}}>{message.text}</Alert>}
            </DialogContent>
            <DialogActions>
                <Button variant="contained" color="secondary" onClick={resetPassword}
                        disabled={done || resetting || username == null || confirmedUserName !== username}>
                    Reset password
                </Button>
                <Button onClick={onClose} color="primary">
                    Close
                </Button>
            </DialogActions>
        </Dialog>
    );
}
