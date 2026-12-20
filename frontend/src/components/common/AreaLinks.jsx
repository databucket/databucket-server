import React from 'react';
import {Box, IconButton, Tooltip} from '@mui/material';
import {
    ManageAccounts as ManagementIcon,
    Settings as SettingsIcon
} from '@mui/icons-material';
import DataIcon from './BucketsIcon';
import LeavingLink from '../utils/LeavingLink';
import {
    getLastManagementPageName,
    getLastSettingsPageName,
    hasAdminRole,
    hasProject,
    hasSuperRole
} from '../../utils/ConfigurationStorage';
import {getProjectDataPath, getProjectSettingsPath} from '../../route/AppRouter';

/**
 * The areas Data, Settings, Management as icons in the bar, before the user menu, in this order on every page: the current
 * one in the secondary color; only those the user may open, nothing when that is one area (a member: only Data).
 */
export default function AreaLinks({area}) {
    const areas = [
        hasProject() && {key: 'data', label: 'Data', icon: DataIcon, to: getProjectDataPath()},
        hasProject() && hasAdminRole() && {key: 'settings', label: 'Settings', icon: SettingsIcon,
            to: `${getProjectSettingsPath()}/${getLastSettingsPageName()}`},
        hasSuperRole() && {key: 'management', label: 'Management', icon: ManagementIcon,
            to: `/management/${getLastManagementPageName()}`}
    ].filter(Boolean);
    if (areas.length < 2)
        return null;
    return (
        <Box component="nav" aria-label="Areas" sx={{display: 'flex', flexShrink: 0}}>
            {areas.map(({key, label, icon: Icon, to}) => (
                <Tooltip key={key} title={label}>
                    <IconButton color={key === area ? 'secondary' : 'inherit'} component={LeavingLink} to={to} aria-label={label}
                                aria-current={key === area ? 'page' : undefined}
                                // the bar gives all its buttons its own color: the current one has to say it again
                                sx={key === area ? {'&&': {color: 'secondary.main'}} : undefined}>
                        <Icon/>
                    </IconButton>
                </Tooltip>
            ))}
        </Box>
    );
}
