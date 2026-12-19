import React from 'react';
import {Box, IconButton, Tooltip} from '@mui/material';
import {
    ManageAccounts as ManagementIcon,
    Settings as SettingsIcon,
    TableChart as DataIcon
} from '@mui/icons-material';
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
 * The other areas (Data, Settings, Management) as icons in the bar, next to the user menu: the current one has none, and
 * only those the user may open are shown (a member: none).
 */
export default function AreaLinks({area}) {
    const areas = [
        area !== 'data' && hasProject() && {key: 'data', label: 'Data', icon: DataIcon, to: getProjectDataPath()},
        area !== 'settings' && hasProject() && hasAdminRole() && {key: 'settings', label: 'Settings', icon: SettingsIcon,
            to: `${getProjectSettingsPath()}/${getLastSettingsPageName()}`},
        area !== 'management' && hasSuperRole() && {key: 'management', label: 'Management', icon: ManagementIcon,
            to: `/management/${getLastManagementPageName()}`}
    ].filter(Boolean);
    if (areas.length === 0)
        return null;
    return (
        <Box component="nav" aria-label="Areas" sx={{display: 'flex', flexShrink: 0}}>
            {areas.map(({key, label, icon: Icon, to}) => (
                <Tooltip key={key} title={label}>
                    <IconButton color="inherit" component={LeavingLink} to={to} aria-label={label}>
                        <Icon/>
                    </IconButton>
                </Tooltip>
            ))}
        </Box>
    );
}
