import React, {useEffect, useState} from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    InputAdornment,
    MenuItem,
    OutlinedInput,
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import {Add, Block as RevokeIcon, FileCopy as CopyIcon} from '@mui/icons-material';
import {getBaseUrl} from '../../utils/UrlBuilder';
import {getDeleteOptions, getGetOptions, getPostOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import ViewGrid from '../utils/ViewGrid';

const DAY = 24 * 60 * 60 * 1000;
const formatDate = value => value != null ? new Date(value).toLocaleString() : '';
const pad = number => String(number).padStart(2, '0');
// a date of the date field (yyyy-mm-dd) in the local time zone
const dateText = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const VALIDITIES = [30, 90, 365];

/**
 * The tab API tokens of a user in Settings > Users: the tokens of the user in this project for AI agents (MCP) and robots,
 * created here (the token is shown once) and revoked here. A token acts as the user, with the user's role.
 */
export default function ApiTokens({user, roleName}) {
    const [tokens, setTokens] = useState(null);
    const [maxDays, setMaxDays] = useState(null);
    const [error, setError] = useState(null);
    const [creating, setCreating] = useState(false);
    const [revoking, setRevoking] = useState(null);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let shown = true;
        setError(null);
        fetch(getBaseUrl(`users/${user.id}/api-tokens`), getGetOptions())
            .then(handleErrors)
            .then(result => shown && setTokens(result))
            .catch(e => shown && setError(String(e)));
        return () => {
            shown = false;
        };
    }, [user.id, reloadKey]);

    useEffect(() => {
        fetch(getBaseUrl('users/api-tokens/config'), getGetOptions())
            .then(handleErrors)
            .then(result => setMaxDays(result.maxDays))
            .catch(() => setMaxDays(365));
    }, []);

    const columns = [
        {title: 'Name', field: 'name', minWidth: 140, flex: 1},
        {title: 'Token', field: 'prefix', width: 125, render: token =>
                <Typography variant="body2" component="span" sx={{fontFamily: 'monospace'}}>{`${token.prefix}…`}</Typography>},
        {title: 'Expires', field: 'expiresAt', width: 165, render: token => <Expires token={token}/>},
        {title: 'Last used', field: 'lastUsedAt', width: 165, render: token => token.lastUsedAt != null ? formatDate(token.lastUsedAt)
                : <Typography variant="body2" component="span" color="text.secondary">Never</Typography>},
        {title: 'Created', field: 'createdAt', width: 165, render: token =>
                `${formatDate(token.createdAt)}${token.createdBy ? `, ${token.createdBy}` : ''}`},
        {title: '', field: 'id', width: 56, sorting: false, render: token =>
                <Tooltip title="Revoke">
                    <IconButton size="small" aria-label={`Revoke ${token.name}`} onClick={() => setRevoking(token)}>
                        <RevokeIcon fontSize="small"/>
                    </IconButton>
                </Tooltip>}
    ];

    return (
        <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
            <Box sx={{display: 'flex', alignItems: 'flex-start', gap: 2, px: 3, py: 1.5, flexShrink: 0}}>
                <Typography variant="body2" component="div" color="text.secondary" sx={{flex: 1}}>
                    {'For AI agents (MCP) and robots, which can\'t sign in every day: sent as '}
                    <Box component="code" sx={{fontSize: '0.85em'}}>Authorization: Bearer &lt;token&gt;</Box>
                    {'. A token acts as this user, with the user\'s role, in this project, until it expires or is revoked.'}
                </Typography>
                <Button size="small" variant="outlined" startIcon={<Add/>} onClick={() => setCreating(true)}
                        disabled={user.enabled === false}>
                    Create token
                </Button>
            </Box>
            <Box sx={{flex: 1, minHeight: 0}}>
                {error != null
                    ? <Typography color="error" sx={{px: 3}}>{error}</Typography>
                    : tokens != null && <ViewGrid columns={columns} data={tokens} sorting={false} wrap maxHeight="100%"
                                                  emptyText="The user has no API tokens."/>}
            </Box>
            {creating && <CreateTokenDialog user={user} roleName={roleName} maxDays={maxDays ?? 365}
                                            onCreated={() => setReloadKey(key => key + 1)}
                                            onClose={() => setCreating(false)}/>}
            {revoking != null && <RevokeTokenDialog user={user} token={revoking}
                                                    onRevoked={() => setReloadKey(key => key + 1)}
                                                    onClose={() => setRevoking(null)}/>}
        </Box>
    );
}

// a token ending within this many days is marked, so a new one is made in time
const SOON_DAYS = 14;

function Expires({token}) {
    const days = Math.ceil((new Date(token.expiresAt).getTime() - Date.now()) / DAY);
    if (token.expired || days <= 0)
        return <Typography variant="body2" component="span" color="error">{`Expired ${formatDate(token.expiresAt)}`}</Typography>;
    return (
        <Box component="span">
            {formatDate(token.expiresAt)}
            {days <= SOON_DAYS &&
                <Typography variant="body2" component="span" display="block" sx={{color: 'warning.main', fontWeight: 500}}>
                    {days === 1 ? 'Expires within a day' : `Expires in ${days} days`}
                </Typography>}
        </Box>
    );
}

function CreateTokenDialog({user, roleName, maxDays, onCreated, onClose}) {
    const validities = VALIDITIES.filter(days => days <= maxDays);
    const [name, setName] = useState('');
    const [validity, setValidity] = useState(String(validities.includes(90) ? 90 : validities[0] ?? 'date'));
    const [date, setDate] = useState(dateText(new Date(Date.now() + 30 * DAY)));
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);
    const [created, setCreated] = useState(null);
    const [copied, setCopied] = useState(null);

    const minDate = dateText(new Date(Date.now() + DAY));
    const maxDate = dateText(new Date(Date.now() + maxDays * DAY));
    const dateValid = date >= minDate && date <= maxDate;

    const create = () => {
        // a chosen date: the token works to the end of that day
        const request = validity === 'date'
            ? {name, expiresAt: new Date(`${date}T23:59:59`).toISOString()}
            : {name, days: Number(validity)};
        setSending(true);
        setError(null);
        fetch(getBaseUrl(`users/${user.id}/api-tokens`), getPostOptions(request))
            .then(handleErrors)
            .then(result => {
                setCreated(result);
                onCreated();
            })
            .catch(e => setError(String(e)))
            .finally(() => setSending(false));
    };

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(created.token);
            setCopied(true);
        } catch (e) {
            setCopied(false);
        }
    };

    return (
        <Dialog open onClose={created != null ? undefined : onClose} maxWidth="sm" fullWidth aria-labelledby="create-token-title">
            <DialogTitle id="create-token-title">{`New API token of ${user.username}`}</DialogTitle>
            <DialogContent dividers>
                {created == null ? <>
                    <TextField label="Name" placeholder="What it is for, e.g. Claude Code" value={name} autoFocus fullWidth
                               size="small" margin="dense" inputProps={{maxLength: 100}}
                               onChange={event => setName(event.target.value)}/>
                    <Box sx={{display: 'flex', gap: 2, mt: 1}}>
                        <TextField select label="Valid for" value={validity} size="small" margin="dense" sx={{minWidth: 180}}
                                   onChange={event => setValidity(event.target.value)}>
                            {validities.map(days => <MenuItem key={days} value={String(days)}>{`${days} days`}</MenuItem>)}
                            <MenuItem value="date">Until a date</MenuItem>
                        </TextField>
                        {validity === 'date' &&
                            <TextField type="date" label="Until" value={date} size="small" margin="dense"
                                       error={!dateValid}
                                       helperText={dateValid ? null : `From ${minDate} to ${maxDate}`}
                                       InputLabelProps={{shrink: true}} inputProps={{min: minDate, max: maxDate}}
                                       onChange={event => setDate(event.target.value)}/>}
                    </Box>
                    <Typography variant="caption" component="div" color="text.secondary" sx={{mt: 1}}>
                        {`At most ${maxDays} days. The token acts with the role of the user${roleName ? ` (${roleName})` : ''}.`}
                    </Typography>
                    {error != null && <Alert severity="error" sx={{mt: 2}}>{error}</Alert>}
                </> : <>
                    <Alert severity="warning" sx={{mb: 2}}>
                        Copy the token now: it is shown only this once.
                    </Alert>
                    <OutlinedInput value={created.token} readOnly fullWidth size="small"
                                   inputProps={{'aria-label': 'API token'}}
                                   sx={{fontFamily: 'monospace'}}
                                   endAdornment={<InputAdornment position="end">
                                       <Tooltip title="Copy">
                                           <IconButton aria-label="Copy the token" onClick={copy} edge="end">
                                               <CopyIcon/>
                                           </IconButton>
                                       </Tooltip>
                                   </InputAdornment>}/>
                    {copied === true && <Alert severity="success" sx={{mt: 2}}>The token has been copied.</Alert>}
                    {copied === false && <Alert severity="error" sx={{mt: 2}}>Copying has failed. Select the token and copy it.</Alert>}
                    <Typography variant="body2" color="text.secondary" sx={{mt: 2}}>
                        {`Valid until ${formatDate(created.expiresAt)}. Send it in the header `}
                        <Box component="code" sx={{fontSize: '0.85em'}}>Authorization: Bearer &lt;token&gt;</Box>
                        {' to the API or to the MCP server (/mcp).'}
                    </Typography>
                </>}
            </DialogContent>
            <DialogActions>
                {created == null ? <>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button variant="contained" color="secondary" onClick={create}
                            disabled={sending || name.trim() === '' || (validity === 'date' && !dateValid)}>
                        Create
                    </Button>
                </> : <Button variant="contained" color="secondary" onClick={onClose}>Done</Button>}
            </DialogActions>
        </Dialog>
    );
}

function RevokeTokenDialog({user, token, onRevoked, onClose}) {
    const [sending, setSending] = useState(false);
    const [error, setError] = useState(null);

    const revoke = () => {
        setSending(true);
        setError(null);
        fetch(getBaseUrl(`users/${user.id}/api-tokens/${token.id}`), getDeleteOptions())
            .then(handleErrors)
            .then(() => {
                onRevoked();
                onClose();
            })
            .catch(e => {
                setError(String(e));
                setSending(false);
            });
    };

    return (
        <Dialog open onClose={onClose} aria-labelledby="revoke-token-title">
            <DialogTitle id="revoke-token-title">Revoke API token</DialogTitle>
            <DialogContent dividers>
                <Typography>{`The token '${token.name}' of ${user.username} stops working at once. This can't be undone.`}</Typography>
                {error != null && <Alert severity="error" sx={{mt: 2}}>{error}</Alert>}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>Cancel</Button>
                <Button variant="contained" color="error" onClick={revoke} disabled={sending}>Revoke</Button>
            </DialogActions>
        </Dialog>
    );
}
