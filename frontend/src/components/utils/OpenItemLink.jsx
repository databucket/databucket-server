import React from 'react';
import {IconButton, Tooltip} from '@mui/material';
import NorthEast from '@mui/icons-material/NorthEast';
import LeavingLink from './LeavingLink';
import {getProjectSettingsPath} from '../../route/AppRouter';

/**
 * An icon that opens the page of a chosen or linked item, with the item chosen there.
 * page: of Settings ("columns"), or a function that gives the path of another list (Management).
 */
export default function OpenItemLink({page, id, name, ...props}) {
    const label = `Open "${name}"`;
    return (
        <Tooltip title={label} disableInteractive>
            <IconButton size="small" component={LeavingLink} aria-label={label} {...props}
                        to={`${typeof page === 'function' ? page() : `${getProjectSettingsPath()}/${page}`}/${id}`}>
                <NorthEast sx={{fontSize: 18}}/>
            </IconButton>
        </Tooltip>
    );
}
