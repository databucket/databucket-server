import React, {useCallback, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
    Box,
    Divider,
    Drawer as MuiDrawer,
    IconButton,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    ListSubheader,
    Toolbar,
    Tooltip,
    Typography
} from '@mui/material';
import {styled, useTheme} from '@mui/material/styles';
import {ChevronLeft as ChevronLeftIcon, Menu as MenuIcon} from '@mui/icons-material';
import AreaLinks from './AreaLinks';
import QuickSearch from './QuickSearch';
import {appBarHeight, CustomAppBar, drawerClosedWidth, drawerWidth} from './CustomAppBar';
import UserProfile from '../data/UserProfile';
import InfoDialog from '../dialogs/InfoDialog';
import LeavingLink from '../utils/LeavingLink';
import {MessageBox} from '../utils/MessageBox';
import {openProject, signOut} from '../utils/AuthHelper';
import {whenLeaving} from '../../utils/UnsavedChanges';
import {getButtonColor, getGetOptions, getTableToolbarBackgroundColor} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import {getSessionUrl} from '../../utils/UrlBuilder';

// the side panel of Settings and Management: open unless the user closed it (the data keeps its own)
const PANEL_OPEN = 'area-panel-open';
const isPanelOpen = () => localStorage.getItem(PANEL_OPEN) !== 'false';

const opened = theme => ({
    width: drawerWidth,
    transition: theme.transitions.create('width', {
        easing: theme.transitions.easing.sharp, duration: theme.transitions.duration.enteringScreen
    }),
    overflowX: 'hidden'
});

const closed = theme => ({
    width: `calc(${theme.spacing(9)} + 1px)`,
    transition: theme.transitions.create('width', {
        easing: theme.transitions.easing.sharp, duration: theme.transitions.duration.leavingScreen
    }),
    overflowX: 'hidden'
});

const Drawer = styled(MuiDrawer, {shouldForwardProp: prop => prop !== 'open'})(({theme, open}) => ({
    width: drawerWidth,
    flexShrink: 0,
    whiteSpace: 'nowrap',
    boxSizing: 'border-box',
    ...(open ? {...opened(theme), '& .MuiDrawer-paper': opened(theme)} : {...closed(theme), '& .MuiDrawer-paper': closed(theme)})
}));

/** A link of the side panel: an icon and its name (a tooltip when the panel is narrow). */
const PanelLink = ({label, icon: Icon, to, selected, open, color}) => (
    <ListItem disablePadding>
        <Tooltip title={open ? '' : label} placement="right">
            <ListItemButton component={LeavingLink} to={to} selected={selected} aria-label={label}
                            aria-current={selected ? 'page' : undefined}>
                <ListItemIcon sx={{color}}><Icon/></ListItemIcon>
                <ListItemText primary={label}/>
            </ListItemButton>
        </Tooltip>
    </ListItem>
);

/**
 * The frame of Settings and Management, as that of the data: the blue bar with the name of the area and the user menu, the
 * side panel with the pages of the area; the other areas (Data, Settings or Management) in the bar.
 * pages: [{value, label, icon, to, group}] (a group: its pages one after another), value: the page shown.
 */
export default function AreaShell({area, title, pages, value, children}) {
    const theme = useTheme();
    const navigate = useNavigate();
    const [open, setOpen] = useState(isPanelOpen());
    // the projects the user can go to, in the user menu (read each time it opens)
    const [projects, setProjects] = useState(null);
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const color = getButtonColor(theme);

    const toggle = value => {
        setOpen(value);
        localStorage.setItem(PANEL_OPEN, String(value));
    };

    const fetchProjects = useCallback(() => {
        fetch(getSessionUrl('projects'), getGetOptions())
            .then(handleErrors)
            .then(setProjects)
            .catch(error => console.log(error));
    }, []);

    const onLogout = () => whenLeaving(() => {
        if (signOut())
            navigate('/login');
    });

    const onChangeProject = projectId => whenLeaving(() => openProject(projectId)
        .catch(error => setMessageBox({open: true, severity: 'error', title: 'Error', message: error})));

    return (<>
        <Box sx={{display: 'flex'}}>
            <CustomAppBar open={open} position="fixed">
                <Toolbar variant="dense" sx={{minHeight: appBarHeight}}>
                    <IconButton color="inherit" aria-label="open drawer" onClick={() => toggle(true)} edge="start"
                                sx={{mr: 2, ...(open && {display: 'none'})}} size="large">
                        <MenuIcon/>
                    </IconButton>
                    <Typography variant="h6" component="div" sx={{flexGrow: 1}}>{title}</Typography>
                    <QuickSearch/>
                    <AreaLinks area={area}/>
                    <UserProfile projects={projects} onOpen={fetchProjects} onLogout={onLogout} onChangeProject={onChangeProject}/>
                </Toolbar>
            </CustomAppBar>
            <Drawer variant="permanent" open={open}
                    // in the light theme as the bar over the table
                    PaperProps={{sx: theme.palette.mode === 'light' ? {backgroundColor: getTableToolbarBackgroundColor(theme)} : undefined}}>
                <Box sx={{display: 'flex', alignItems: 'center', justifyContent: 'flex-end', px: 1, height: appBarHeight, flexShrink: 0}}>
                    <IconButton onClick={() => toggle(false)} size="large" aria-label="close drawer"><ChevronLeftIcon/></IconButton>
                </Box>
                <Divider/>
                <List component="nav" aria-label={title} dense sx={{overflowY: 'auto', overflowX: 'hidden', flex: '0 1 auto'}}>
                    {pages.map((page, index) => {
                        // a new group: its name over it in the open panel, a line in the narrow one
                        const first = page.group != null && page.group !== pages[index - 1]?.group;
                        return (
                            <React.Fragment key={page.value}>
                                {first && (open
                                    ? <ListSubheader disableSticky
                                                     sx={{lineHeight: '28px', mt: index > 0 ? 1 : 0, bgcolor: 'transparent',
                                                         fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.08em'}}>
                                        {page.group}
                                    </ListSubheader>
                                    : index > 0 && <Divider sx={{my: 0.5}}/>)}
                                <PanelLink {...page} selected={page.value === value} open={open} color={color}/>
                            </React.Fragment>
                        );
                    })}
                </List>
                <Divider/>
                {/* at the bottom, as in the data */}
                <List sx={{mt: 'auto', flexShrink: 0}}>
                    <InfoDialog/>
                </List>
            </Drawer>
            <Box component="main" sx={{
                flexGrow: 1, minWidth: 0,
                maxWidth: `calc(100% - ${open ? drawerWidth : drawerClosedWidth}px)`
            }}>
                {/* the room of the bar */}
                <Box sx={{height: appBarHeight}}/>
                {children}
            </Box>
        </Box>
        {/* outside the row: its root would take room from the page */}
        <MessageBox config={messageBox} onClose={() => setMessageBox({...messageBox, open: false})}/>
    </>);
}
