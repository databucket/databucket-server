import React, {useContext, useEffect, useState} from 'react';
import Box from '@mui/material/Box';
import Divider from '@mui/material/Divider';
import MuiDrawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Toolbar from '@mui/material/Toolbar';
import {styled, useTheme} from '@mui/material/styles';
import {
    ChevronLeft as ChevronLeftIcon,
    ChevronRight as ChevronRightIcon,
    Menu as MenuIcon
} from '@mui/icons-material';
import UserProfile from "./UserProfile";
import {
    hasProject,
    hasRobotRole,
    getActiveProjectId,
    hasToken,
    isLeftPanelOpen,
    setLeftPanelOpen,
    setPathname
} from "../../utils/ConfigurationStorage";
import {openProject, signOut} from "../utils/AuthHelper";
import {whenLeaving} from "../../utils/UnsavedChanges";
import {Link, Navigate} from 'react-router-dom';
import BucketDataGrid from "./BucketDataGrid";
import GroupMenuSelector from "./GroupMenuSelector";
import BucketListSelector from "./BucketListSelector";
import InfoDialog from "../dialogs/InfoDialog";
import OverviewDialog from "../dialogs/OverviewDialog";
import AreaLinks from "../common/AreaLinks";
import QuickSearch, {OPEN_ROW_EVENT, OPEN_VIEW_EVENT, SEARCH_TEXT_EVENT} from "../common/QuickSearch";
import BucketTabSelector from "./BucketTabSelector";
import useBucketAddress from "./useBucketAddress";
import {MessageBox} from "../utils/MessageBox";
import {getButtonColor, getTableToolbarBackgroundColor} from "../../utils/TableHelper";
import {getSwaggerDocPath} from "../../utils/UrlBuilder";
import AccessContext from "../../context/access/AccessContext";
import {
    CenteredWaitingCircularProgress
} from "../utils/CenteredWaitingCircularProgress";
import {
    appBarHeight,
    CustomAppBar,
    drawerClosedWidth,
    drawerWidth
} from "../common/CustomAppBar";

const openedMixin = (theme) => ({
    width: drawerWidth,
    transition: theme.transitions.create('width', {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.enteringScreen,
    }),
    overflowX: 'hidden',
});

const closedMixin = (theme) => ({
    transition: theme.transitions.create('width', {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.leavingScreen,
    }),
    overflowX: 'hidden',
    width: `calc(${theme.spacing(9)} + 1px)`,
});

const Main = styled('main', {shouldForwardProp: (prop) => prop !== 'open'})(
    ({theme, open}) => ({
        flexGrow: 1,
        padding: theme.spacing(0),
        transition: theme.transitions.create('margin', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.leavingScreen,
        }),
        marginLeft: 0,
        maxWidth: `calc(100% - ${drawerClosedWidth}px)`,
        ...(open && {
            maxWidth: `calc(100% - ${drawerWidth}px)`,
            transition: theme.transitions.create('margin', {
                easing: theme.transitions.easing.easeOut,
                duration: theme.transitions.duration.enteringScreen,
            }),
        }),
    }),
);

const Drawer = styled(MuiDrawer, {shouldForwardProp: (prop) => prop !== 'open'})(
    ({theme, open}) => ({
        width: drawerWidth,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        boxSizing: 'border-box',
        ...(open && {
            ...openedMixin(theme),
            '& .MuiDrawer-paper': openedMixin(theme),
        }),
        ...(!open && {
            ...closedMixin(theme),
            '& .MuiDrawer-paper': closedMixin(theme),
        }),
    }),
);

const DrawerHeader = styled('div')(({theme}) => ({
    display: 'flex',
    alignItems: 'center',
    padding: theme.spacing(0, 1),
    // the content starts below the app bar
    height: appBarHeight,
    flexShrink: 0,
    justifyContent: 'flex-end',
}));
export default function ProjectData() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const theme = useTheme();
    const [open, setOpen] = useState(isLeftPanelOpen());
    const [logged, setLogged] = useState(hasToken() && hasProject());
    const accessContext = useContext(AccessContext);
    const {
        fetchAccessTree,
        projects,
        views,
        fetchSessionClasses,
        columns, fetchSessionColumns,
        filters, fetchSessionFilters,
        fetchSessionTags,
        fetchSessionSvgs,
        tasks, fetchSessionTasks,
        enums, fetchSessionEnums,
        fetchSessionUsers
    } = accessContext;
    useBucketAddress();

    useEffect(() => {
        fetchSessionUsers();
        fetchAccessTree();
        fetchSessionClasses();
        fetchSessionTags();
        fetchSessionSvgs();
        fetchSessionEnums();
    }, []);

    useEffect(() => {
        if (views != null && tasks != null && filters == null) {
            fetchSessionFilters();
        }
    }, [views, tasks]);

    useEffect(() => {
        if (views != null) {
            if (columns == null) {
                fetchSessionColumns();
            }
            if (tasks == null) {
                fetchSessionTasks();
            }
        }
    }, [views]);

    useEffect(() => {
        const project = projects?.find(project => project.id === getActiveProjectId());
        document.title = project != null ? 'Databucket - ' + project.name : 'Databucket';
    }, [projects]);

    const handleDrawerOpen = (event) => {
        event.stopPropagation();
        setOpen(true);
        setLeftPanelOpen(true);
    };

    const handleDrawerClose = (event) => {
        event.stopPropagation();
        setOpen(false);
        setLeftPanelOpen(false);
    };

    // unsaved changes of the data grid are asked about first
    const handleLogout = () => whenLeaving(() => {
        if (signOut())
            setLogged(hasToken());
    });

    // a bucket or a view of one chosen in the search: the address is read only when the page opens, so the bucket is
    // opened as from the side panel; a view of the active bucket goes to its table (the last active view of the bucket
    // is already set, for another bucket)
    const openFromSearch = (bucket, viewId, row = false, text = false) => {
        const known = accessContext.buckets?.find(({id}) => id === bucket.id);
        if (known == null)
            return;
        if (accessContext.activeBucket?.id === known.id) {
            if (row)
                window.dispatchEvent(new CustomEvent(OPEN_ROW_EVENT));
            else if (text)
                window.dispatchEvent(new CustomEvent(SEARCH_TEXT_EVENT));
            else if (viewId != null)
                whenLeaving(() => window.dispatchEvent(new CustomEvent(OPEN_VIEW_EVENT, {detail: {bucketId: known.id, viewId}})));
        } else
            accessContext.addTab(known);
    };

    const onChangeProject = (projectId) => {
        openProject(projectId)
            .catch(error => {
                setMessageBox({
                    open: true,
                    severity: 'error',
                    title: 'Error',
                    message: error
                });
            });
    };

    if (!logged) {
        return (<Navigate to="/login"/>);
    }

    if (projects == null || enums == null || columns == null || filters == null
        || tasks == null) {
        return (<CenteredWaitingCircularProgress/>);
    }

    setPathname(null); // clear path
    return (
        <>
            <Box sx={{display: 'flex'}}>
                <CustomAppBar open={open} position="fixed">
                    <Toolbar variant="dense" sx={{minHeight: appBarHeight}}>
                        <IconButton
                            color="inherit"
                            aria-label="open drawer"
                            onClick={handleDrawerOpen}
                            edge="start"
                            sx={{mr: 2, ...(open && {display: 'none'})}}
                            size="large">
                            <MenuIcon/>
                        </IconButton>
                        <BucketTabSelector/>
                        <QuickSearch onOpenBucket={openFromSearch}/>
                        <AreaLinks area="data"/>
                        <UserProfile onLogout={handleLogout} onChangeProject={onChangeProject}/>
                    </Toolbar>
                </CustomAppBar>
                <Drawer
                    variant="permanent"
                    open={open}
                    // in the light theme as the bar over the table
                    PaperProps={{sx: theme.palette.mode === 'light'
                        ? {backgroundColor: getTableToolbarBackgroundColor(theme)} : undefined}}
                >
                    <DrawerHeader>
                        <IconButton onClick={handleDrawerClose} size="large">
                            {theme.direction === 'rtl' ? <ChevronRightIcon/> : <ChevronLeftIcon/>}
                        </IconButton>
                    </DrawerHeader>
                    <Divider/>
                    <GroupMenuSelector open={open}/>
                    <BucketListSelector open={open}/>
                    <Divider/>
                    <List sx={{marginTop: "auto"}}>
                        <OverviewDialog/>
                        {
                            hasRobotRole() && (
                                <ListItem disablePadding>
                                    <ListItemButton target='_blank'
                                                    component={Link}
                                                    to={getSwaggerDocPath()}>
                                        <ListItemIcon>
                                            <svg viewBox="0 0 24 24"
                                                 xmlns="http://www.w3.org/2000/svg"
                                                 width="24" height="24"
                                                 fill={getButtonColor(theme)}>
                                                <path
                                                    d="M 12 0 C 5.383 0 0 5.383 0 12 s 5.383 12 12 12 c 6.616 0 12 -5.383 12 -12 S 18.616 0 12 0 z m 0 2 c 5.995 0 10 5 10 10 c 0 5.995 -5 10 -10 10 c -5.996 0 -10 -4 -10 -10 C 2 6 6 2 12 2 z M 8.37 5.868 a 6.707 6.707 0 0 0 -0.423 0.005 c -0.983 0.056 -1.573 0.517 -1.735 1.472 c -0.115 0.665 -0.096 1.348 -0.143 2.017 c -0.013 0.35 -0.05 0.697 -0.115 1.038 c -0.134 0.609 -0.397 0.798 -1.016 0.83 a 2.65 2.65 0 0 0 -0.244 0.042 v 1.463 c 1.126 0.055 1.278 0.452 1.37 1.629 c 0.033 0.429 -0.013 0.858 0.015 1.287 c 0.018 0.406 0.073 0.808 0.156 1.2 c 0.259 1.075 1.307 1.435 2.575 1.218 v -1.283 c -0.203 0 -0.383 0.005 -0.558 0 c -0.43 -0.013 -0.591 -0.12 -0.632 -0.535 c -0.056 -0.535 -0.042 -1.08 -0.075 -1.62 c -0.064 -1.001 -0.175 -1.988 -1.153 -2.625 c 0.503 -0.37 0.868 -0.812 0.983 -1.398 c 0.083 -0.41 0.134 -0.821 0.166 -1.237 c 0.028 -0.415 -0.023 -0.84 0.014 -1.25 c 0.06 -0.665 0.102 -0.937 0.9 -0.91 c 0.12 0 0.235 -0.017 0.369 -0.027 v -1.31 c -0.16 0 -0.31 -0.004 -0.454 -0.006 z m 7.593 0.009 a 4.247 4.247 0 0 0 -0.813 0.06 v 1.274 c 0.245 0 0.434 0 0.623 0.005 c 0.328 0.004 0.577 0.13 0.61 0.494 c 0.032 0.332 0.031 0.669 0.064 1.006 c 0.065 0.669 0.101 1.347 0.217 2.007 c 0.102 0.544 0.475 0.95 0.941 1.283 c -0.817 0.549 -1.057 1.333 -1.098 2.215 c -0.023 0.604 -0.037 1.213 -0.069 1.822 c -0.028 0.554 -0.222 0.734 -0.78 0.748 c -0.157 0.004 -0.31 0.018 -0.484 0.028 v 1.305 c 0.327 0 0.627 0.019 0.927 0 c 0.932 -0.055 1.495 -0.507 1.68 -1.412 c 0.078 -0.498 0.124 -1 0.138 -1.504 c 0.032 -0.461 0.028 -0.927 0.074 -1.384 c 0.069 -0.715 0.397 -1.01 1.112 -1.057 a 0.972 0.972 0 0 0 0.199 -0.046 v -1.463 c -0.12 -0.014 -0.204 -0.027 -0.291 -0.032 c -0.536 -0.023 -0.804 -0.203 -0.937 -0.71 a 5.146 5.146 0 0 1 -0.152 -0.993 c -0.037 -0.618 -0.033 -1.241 -0.074 -1.86 c -0.08 -1.192 -0.794 -1.753 -1.887 -1.786 z m -6.89 5.28 a 0.844 0.844 0 0 0 -0.083 1.684 h 0.055 a 0.83 0.83 0 0 0 0.877 -0.78 v -0.046 a 0.845 0.845 0 0 0 -0.83 -0.858 z m 2.911 0 a 0.808 0.808 0 0 0 -0.834 0.78 c 0 0.027 0 0.05 0.004 0.078 c 0 0.503 0.342 0.826 0.859 0.826 c 0.507 0 0.826 -0.332 0.826 -0.853 c -0.005 -0.503 -0.342 -0.836 -0.855 -0.831 z m 2.963 0 a 0.861 0.861 0 0 0 -0.876 0.835 c 0 0.47 0.378 0.849 0.849 0.849 h 0.009 c 0.425 0.074 0.853 -0.337 0.881 -0.83 c 0.023 -0.457 -0.392 -0.854 -0.863 -0.854 z"/>
                                            </svg>
                                        </ListItemIcon>
                                        <ListItemText primary={'Swagger'}
                                                      primaryTypographyProps={{style: {color: theme.palette.text.primary}}}/>
                                    </ListItemButton>
                                </ListItem>
                            )
                        }
                        <InfoDialog/>
                    </List>
                </Drawer>
                <Main open={open}>
                    <DrawerHeader/>
                    <BucketDataGrid/>
                </Main>
            </Box>
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </>
    );
}
