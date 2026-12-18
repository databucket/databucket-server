import React, {useState} from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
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
 * The tab Password of a user in Management -> Users: sets a random password after the user name is typed, as in
 * DeleteUserDialog, and shows it once. Given a key per user, so nothing is left of another one.
 * props: username, forceChange (is a change at the next sign-in proposed)
 */
export default function ResetPasswordTab({username, forceChange}) {
    const checkColor = useCheckColor();
    const [confirmedUserName, setConfirmedUserName] = useState('');
    const [changePassword, setChangePassword] = useState(forceChange);
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState(null);
    const [resetting, setResetting] = useState(false);
    const done = password !== '';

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
        <Box sx={{p: 3, maxWidth: 520}}>
            <Typography style={{display: 'inline-block', marginRight: '5px'}}>{'Reset password for the user'}</Typography>
            <Typography style={{display: 'inline-block'}} color={'secondary'}>{username}</Typography>
            <Typography>{'The new password will be randomly generated.'}</Typography>

            <FormControlLabel
                sx={{mt: 1}}
                control={<Checkbox size="small" color={checkColor} checked={changePassword} disabled={done || resetting}
                                   onChange={event => setChangePassword(event.target.checked)}/>}
                label="Force password change at next sign-in"
            />
            {!changePassword &&
                <Typography variant="caption" component="div" color="text.secondary">
                    {'The password stays valid until it is changed. It suits the accounts of scripts and AI agents.'}
                </Typography>}

            <Typography style={{marginTop: '15px', marginBottom: '4px'}}>{'Please type the user name to confirm.'}</Typography>
            <FormControl variant="outlined" fullWidth={true} size="small">
                <OutlinedInput
                    value={confirmedUserName}
                    onChange={event => setConfirmedUserName(event.target.value)}
                    inputProps={{'aria-label': 'user name'}}
                    disabled={done}
                />
            </FormControl>

            <Button variant="contained" color="secondary" onClick={resetPassword} sx={{mt: 2}}
                    disabled={done || resetting || username == null || confirmedUserName !== username}>
                Reset password
            </Button>

            {done && <>
                <Typography style={{marginTop: '15px', marginBottom: '4px'}}>{'New password'}</Typography>
                <FormControl variant="outlined" fullWidth={true} size="small">
                    <OutlinedInput
                        value={password}
                        readOnly
                        inputProps={{'aria-label': 'new password'}}
                        sx={{fontFamily: 'monospace'}}
                        endAdornment={<InputAdornment position="end">
                            <Tooltip title="Copy">
                                <IconButton aria-label="Copy the password" onClick={copyPassword} edge="end">
                                    <CopyIcon/>
                                </IconButton>
                            </Tooltip>
                        </InputAdornment>}
                    />
                </FormControl>
            </>}

            {message != null && <Alert severity={message.severity} sx={{mt: 2}}>{message.text}</Alert>}
        </Box>
    );
}
