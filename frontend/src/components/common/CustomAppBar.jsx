import {AppBar, lighten, alpha, styled, Tab} from "@mui/material";
import {DarkTheme} from "../../utils/Themes";

// the project data, Settings and Management
export const appBarHeight = 56;
export const drawerClosedWidth = 73;
export const drawerWidth = 260;
// the height left to a page of Settings or Management under the bar
export const AREA_PAGE_HEIGHT = `calc(100vh - ${appBarHeight}px)`;

// the icons and the names of the tabs in the bar: not quite white; the bar is dark in both themes
const BAR_COLOR = DarkTheme.palette.text.primary;

export const CustomAppBar = styled(AppBar, {
    shouldForwardProp: (prop) => prop !== 'open',
})(({ theme, open }) => ({
    background: theme.common.toolbar.backgroundColor,
    zIndex: theme.zIndex.drawer + 1,
    // not the current area (secondary): its own color must not depend on the order of the rules in the style sheet
    '& .MuiIconButton-root:not(.MuiIconButton-colorSecondary)': {color: BAR_COLOR},
    transition: theme.transitions.create(['margin', 'width'], {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.leavingScreen,
    }),
    ...(open && {
        width: `calc(100% - ${drawerWidth}px)`,
        marginLeft: drawerWidth,
        transition: theme.transitions.create(['margin', 'width'], {
            easing: theme.transitions.easing.easeOut,
            duration: theme.transitions.duration.enteringScreen,
        }),
    }),
}));

export const CustomTab = styled(Tab)(({theme}) => ({

    // the height of the bar, whatever is in the tab
    minHeight: appBarHeight,
    height: appBarHeight,
    paddingTop: 0,
    paddingBottom: 0,
    color: BAR_COLOR,

    "&:hover": {
        opacity: 0.9,
        color: BAR_COLOR,
        backgroundColor: lighten(theme.common.toolbar.backgroundColor, 0.05)
    },

    '&.Mui-selected': {
        color: BAR_COLOR,
    },

}));
