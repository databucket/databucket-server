import React, {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {Button, Typography} from '@mui/material';
import {getActiveProjectId, setActiveProjectId, setPathname, setToken} from '../../utils/ConfigurationStorage';
import {getPostOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import {getBaseUrl} from '../../utils/UrlBuilder';
import {getProjectDataPath} from '../../route/AppRouter';
import {CenteredWaitingCircularProgress} from '../utils/CenteredWaitingCircularProgress';

// The server reads the data from the active project, so a link to the data of another project (/project/<id>/…)
// switches to that project first (the server checks that the user belongs to it). Otherwise the link would show the
// bucket or the row with the same name and id in the active project.
export default function LinkedProject({children}) {
    const linkProjectId = parseInt(useParams().projectId, 10);
    const [project, setProject] = useState(Number.isNaN(linkProjectId) || linkProjectId === getActiveProjectId() ? 'active' : 'switching');

    useEffect(() => {
        if (project !== 'switching')
            return;
        fetch(getBaseUrl('users/change-project'), getPostOptions({projectId: linkProjectId}))
            .then(handleErrors)
            .then(data => {
                setToken(data.token);
                setActiveProjectId(linkProjectId);
                setProject('active');
            })
            .catch(() => setProject('denied'));
    }, [project, linkProjectId]);

    if (project === 'switching')
        return <CenteredWaitingCircularProgress/>;

    if (project === 'denied') {
        setPathname(null);
        return (
            <>
                <Typography variant="h6" color="error" sx={{p: 3}}>You do not have access to the project of this link.</Typography>
                <Button component={Link} to={getProjectDataPath()} sx={{ml: 2}}>Go to data</Button>
            </>
        );
    }

    return children;
}
