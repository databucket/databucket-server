import React, {useEffect, useState} from "react";
import {Box, Button, FormControl, Input, InputLabel, Link, Paper, Typography} from "@mui/material";
import {handleLoginErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";
import ProjectRequest from "./ProjectRequest";

// the content can be longer than the max-height of PaperClass (projects + message): the paper grows instead
// (inline: the PaperClass rule of the CSS files wins over sx)
const PAPER_STYLE = {maxHeight: 'none'};

// Back always at the bottom of the paper (the paper is a flex column with a min-height)
function BackLink({onClose}) {
    return (
        <Box sx={{width: '100%', mt: 'auto', pt: 6, pb: 2, pl: 5, display: 'flex', justifyContent: 'flex-start'}}>
            <Link component="button" color="inherit" onClick={onClose}>Back</Link>
        </Box>
    );
}

const post = (endpoint, body) => fetch(getBaseUrl(endpoint), {
    method: 'POST',
    body: JSON.stringify(body),
    headers: {'Content-Type': 'application/json'}
}).then(handleLoginErrors);

/**
 * sso.self-registration: after an SSO login without a Databucket account the server redirects to
 * /login/sso?register=<ticket>; here the person creates the account and picks public projects to ask for.
 */
export default function SsoRegistration({ticket, onClose, showError}) {

    const [info, setInfo] = useState(null);
    const [username, setUsername] = useState("");
    const [projectsIds, setProjectsIds] = useState([]);
    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);
    const [created, setCreated] = useState(null);

    useEffect(() => {
        post('public/sso/registration', {ticket})
            .then(data => {
                setInfo(data);
                setUsername(data.username);
            })
            .catch(error => {
                showError('Creating an account failed', error);
                onClose();
            });
    }, [ticket]);

    const register = () => {
        setLoading(true);
        post('public/sso/register', {ticket, username, projectsIds, message})
            .then(data => setCreated(data.username))
            .catch(error => showError('Creating an account failed', error))
            .finally(() => setLoading(false));
    };

    if (created != null)
        return (
            <Paper className="PaperClass" elevation={3} style={PAPER_STYLE}>
                <Typography className="Title" variant="h5">Account created</Typography>
                <Box sx={{width: '85%'}}>
                    <Typography variant="body2" paragraph>
                        Your account <Box component="b" sx={{color: 'secondary.main'}}>{created}</Box> has been created.
                    </Typography>
                    <Typography variant="body2" paragraph>
                        The administrators have been told about it, together with the projects you asked for.
                        Until you are given access to a project, there is nothing to open.
                    </Typography>
                    <Typography variant="body2">
                        Try to sign in again later.
                    </Typography>
                </Box>
                <BackLink onClose={onClose}/>
            </Paper>
        );

    if (info == null)
        return (
            <Paper className="PaperClass" elevation={3} style={PAPER_STYLE}>
                <Typography className="Title" variant="h5">Create an account</Typography>
                <Typography variant="body2" sx={{mb: 3}}>Loading...</Typography>
                <BackLink onClose={onClose}/>
            </Paper>
        );

    const nameValid = username.trim().length >= 1 && username.trim().length <= 50;
    return (
        <Paper className="PaperClass" elevation={3} style={PAPER_STYLE}>
            <Typography className="Title" variant="h5">Create an account</Typography>
            <Typography variant="body2" sx={{width: '85%', mb: 3}}>
                Your identity provider gave the email{' '}
                <Box component="b" sx={{color: 'secondary.main'}}>{info.email}</Box>. There is no Databucket account for
                it yet. Create one and ask the administrators for access to projects.
            </Typography>
            <FormControl sx={{width: '85%'}}>
                <InputLabel htmlFor="sso-registration-username">Username</InputLabel>
                <Input
                    id="sso-registration-username"
                    value={username}
                    onChange={e => setUsername(e.target.value.slice(0, 50))}
                    error={!nameValid}
                />
            </FormControl>
            <ProjectRequest projects={info.projects} selected={projectsIds} onChange={setProjectsIds}
                            message={message} onMessageChange={setMessage}/>
            <Box sx={{width: '85%', mt: 2}}>
                <Button fullWidth variant="contained" color="primary" disabled={!nameValid || loading} onClick={register}>
                    {loading ? 'Processing...' : 'Create account'}
                </Button>
            </Box>
            <BackLink onClose={onClose}/>
        </Paper>
    );
}
