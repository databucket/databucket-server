import React, {useState} from 'react';
import PropTypes from 'prop-types';
import {Box, ButtonBase, ListItemIcon, ListItemText, Menu, MenuItem, Tooltip, Typography} from '@mui/material';
import Check from '@mui/icons-material/Check';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';

ViewMenuSelector.propTypes = {
    views: PropTypes.array.isRequired,
    activeView: PropTypes.object.isRequired,
    onChange: PropTypes.func.isRequired
}

const MAX_WIDTH = 420;

// The name of the view in the toolbar of the data: with more views it is the button of their menu (names with
// descriptions). The description of the shown one is in the tooltip.
export default function ViewMenuSelector({views, activeView, onChange}) {
    const [anchorEl, setAnchorEl] = useState(null);
    const open = anchorEl != null;

    const select = view => {
        setAnchorEl(null);
        onChange(view);
    };

    const name = <Typography variant="h6" component="span" noWrap>{activeView.name}</Typography>;

    if (views.length <= 1)
        return (
            <Tooltip title={activeView.description ?? ''} describeChild>
                <Box sx={{display: 'flex', px: 2, maxWidth: MAX_WIDTH}}>{name}</Box>
            </Tooltip>
        );

    return (
        <>
            <Tooltip title={open ? '' : activeView.description || 'Select view'} describeChild>
                <ButtonBase
                    onClick={event => setAnchorEl(event.currentTarget)}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    sx={{
                        ml: 1, pl: 1, pr: 0.5, py: 0.5, gap: 0.5, borderRadius: 1, maxWidth: MAX_WIDTH,
                        backgroundColor: open ? 'action.selected' : undefined,
                        '&:hover, &.Mui-focusVisible': {backgroundColor: 'action.hover'}
                    }}
                >
                    {name}
                    <KeyboardArrowDown fontSize="small" sx={{color: 'text.secondary'}}/>
                </ButtonBase>
            </Tooltip>
            <Menu anchorEl={anchorEl} open={open} onClose={() => setAnchorEl(null)}
                  PaperProps={{sx: {minWidth: 220, maxWidth: MAX_WIDTH}}}>
                {views.map(view => {
                    const active = view.id === activeView.id;
                    return (
                        <MenuItem key={view.id} dense selected={active} onClick={() => select(view)}>
                            <ListItemIcon>{active && <Check fontSize="small"/>}</ListItemIcon>
                            <ListItemText primary={view.name} secondary={view.description || null}
                                          primaryTypographyProps={{noWrap: true, title: view.name}}
                                          secondaryTypographyProps={{noWrap: true, title: view.description}}/>
                        </MenuItem>
                    );
                })}
            </Menu>
        </>
    );
}
