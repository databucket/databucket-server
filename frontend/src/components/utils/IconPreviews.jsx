import React from 'react';
import {Box, Icon, Typography, useTheme} from '@mui/material';
import {parseCustomSvg} from './SvgHelper';
import {getIconColor} from '../../utils/TableHelper';
import {DarkTheme, LightTheme} from '../../utils/Themes';

/**
 * An icon as large as in the application (24 px), on a panel of each theme, whichever is on now, and in the tab of a bucket
 * on the bar (the same in both themes). In the colors of StyledIcon: on a panel a Material icon has just the chosen color,
 * an SVG a darker or lighter one.
 */
export default function IconPreviews({name, color, svg, sx}) {
    const theme = useTheme();
    const panelColor = mode => svg == null && color ? color : getIconColor(mode, color);
    const previews = [
        ['in light mode', panelColor('light'), LightTheme.palette.background.paper],
        ['in dark mode', panelColor('dark'), DarkTheme.palette.background.paper],
        ['in the bar', getIconColor('banner', color), theme.common.toolbar.backgroundColor]
    ];
    return (
        <Box sx={{display: 'flex', ...sx}}>
            {previews.map(([label, iconColor, backgroundColor]) =>
                // one width whatever the label: at equal distances
                <Box key={label} sx={{width: 88, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5}}>
                    <Box role="img" aria-label={`Icon preview ${label}`} sx={{width: 48, height: 48, display: 'flex',
                        alignItems: 'center', justifyContent: 'center', borderRadius: 1, backgroundColor,
                        border: 1, borderColor: 'divider'}}>
                        {svg != null ? parseCustomSvg(svg, iconColor) : <Icon sx={{color: iconColor}}>{name}</Icon>}
                    </Box>
                    <Typography variant="caption" color="text.secondary">{label}</Typography>
                </Box>)}
        </Box>
    );
}
