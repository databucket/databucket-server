import {AppBar, lighten, alpha, styled, Tab} from "@mui/material";
import {DarkTheme} from "../../utils/Themes";

// the same in the project data and in Management
export const appBarHeight = 56;
export const drawerClosedWidth = 73;
export const drawerWidth = 260;

// the icons and the names of the tabs in the bar: not quite white; the bar is dark in both themes
const BAR_COLOR = DarkTheme.palette.text.primary;

export const CustomAppBar = styled(AppBar, {
    shouldForwardProp: (prop) => prop !== 'open',
})(({ theme, open }) => ({
    background: theme.common.toolbar.backgroundColor,
    zIndex: theme.zIndex.drawer + 1,
    '& .MuiIconButton-root': {color: BAR_COLOR},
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

export const CustomTabManagement = styled(Tab)(({theme}) => ({

    minHeight: appBarHeight,

    color: alpha(BAR_COLOR, 0.7),

    "&:hover": {
        opacity: 0.9,
        color: BAR_COLOR,
        backgroundColor: lighten(theme.common.toolbar.backgroundColor, 0.05)
    },

    '&.Mui-selected': {
        color: BAR_COLOR,
    },

}));
