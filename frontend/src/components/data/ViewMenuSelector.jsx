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

// The name of the view in the toolbar of the data: with more views it is the button of their menu. The description of a
// view shows up next to the menu when the pointer (or the keyboard) is on it.
export default function ViewMenuSelector({views, activeView, onChange}) {
    const [anchorEl, setAnchorEl] = useState(null);
    const open = anchorEl != null;

    const select = view => {
        setAnchorEl(null);
        onChange(view);
    };

    const name = <Typography variant="h6" component="span" noWrap sx={{fontSize: '1.1rem'}}>{activeView.name}</Typography>;

    return (
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5, pl: 1}}>
            {views.length > 1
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
            </Menu>
        </Box>
    );
}
