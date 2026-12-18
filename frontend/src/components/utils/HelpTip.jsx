import React from 'react';
import {IconButton, Tooltip} from '@mui/material';
import {HelpOutline} from '@mui/icons-material';

/** A question mark next to a title; what the thing is for is in its tooltip (hover, focus or touch). */
export default function HelpTip({label, text}) {
    return (
        <Tooltip title={text} placement="bottom-start" enterTouchDelay={0} leaveTouchDelay={10000}
                 slotProps={{tooltip: {sx: {fontSize: 'body2.fontSize', fontWeight: 'normal', lineHeight: 1.5, maxWidth: 360, p: 1.5}}}}>
            <IconButton size="small" aria-label={label} disableRipple sx={{cursor: 'help'}}><HelpOutline fontSize="small"/></IconButton>
        </Tooltip>
    );
}
