import React, {useState} from 'react';
import PropTypes from 'prop-types';
import {Box, ButtonBase, Divider, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip, Typography} from '@mui/material';
import Check from '@mui/icons-material/Check';
import Edit from '@mui/icons-material/Edit';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import LeavingLink from '../utils/LeavingLink';
import {hasAdminRole} from '../../utils/ConfigurationStorage';
import {getProjectSettingsPath} from '../../route/AppRouter';

ViewMenuSelector.propTypes = {
    views: PropTypes.array.isRequired,
    activeView: PropTypes.object.isRequired,
    onChange: PropTypes.func.isRequired
}

const MAX_WIDTH = 420;

// The name of the view in the toolbar of the data: with more views it is the button of their menu. The description of a
// view shows up next to the menu when the pointer (or the keyboard) is on it. For an admin the menu ends with Edit view
// (the active view in Settings > Views), so it is a menu for them even with one view.
export default function ViewMenuSelector({views, activeView, onChange}) {
    const [anchorEl, setAnchorEl] = useState(null);
    const open = anchorEl != null;
    const admin = hasAdminRole();

    const select = view => {
        setAnchorEl(null);
        onChange(view);
    };

    const name = <Typography variant="h6" component="span" noWrap sx={{fontSize: '1.1rem'}}>{activeView.name}</Typography>;

    return (
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5, pl: 1}}>
            {views.length > 1 || admin
                ? <ButtonBase
                    onClick={event => setAnchorEl(event.currentTarget)}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    sx={{
                        pl: 2, pr: 1, py: 0.5, gap: 0.5, maxWidth: MAX_WIDTH,
                        border: 1, borderColor: 'text.disabled', borderRadius: 5,
                        backgroundColor: open ? 'action.selected' : undefined,
                        '&:hover, &.Mui-focusVisible': {backgroundColor: 'action.hover'}
                    }}
                >
                    {name}
                    <KeyboardArrowDown fontSize="small" sx={{color: 'text.secondary'}}/>
                </ButtonBase>
                : <Box sx={{display: 'flex', pl: 1, pr: 0.5, maxWidth: MAX_WIDTH}}>{name}</Box>}
            <Menu anchorEl={anchorEl} open={open} onClose={() => setAnchorEl(null)}
                  PaperProps={{sx: {minWidth: 180, maxWidth: MAX_WIDTH}}}>
                {views.map(view => {
                    const active = view.id === activeView.id;
                    return (
                        <Tooltip key={view.id} title={view.description ?? ''} placement="right" describeChild disableInteractive>
                            <MenuItem dense selected={active} onClick={() => select(view)} sx={{whiteSpace: 'normal'}}>
                                <ListItemIcon>{active && <Check fontSize="small"/>}</ListItemIcon>
                                <ListItemText primary={view.name}/>
                            </MenuItem>
                        </Tooltip>
                    );
                })}
                {admin && <Divider/>}
                {admin &&
                    <MenuItem dense component={LeavingLink} to={`${getProjectSettingsPath()}/views/${activeView.id}`}
                              onClick={() => setAnchorEl(null)}>
                        <ListItemIcon><Edit fontSize="small"/></ListItemIcon>
                        <ListItemText primary="Edit view"/>
                    </MenuItem>}
            </Menu>
        </Box>
    );
}
