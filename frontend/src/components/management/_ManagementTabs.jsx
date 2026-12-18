import React, {useCallback, useEffect, useState, Suspense, lazy} from 'react';
import {IconButton, Stack, Tabs, Toolbar} from "@mui/material";
import {Close as CloseIcon} from "@mui/icons-material";
import {Navigate, Route, Routes, useLocation} from "react-router-dom";
import {
    getManagementProjectsPath,
    getManagementUsersPath,
    getManagementAuditPath,
    getProjectDataPath
} from "../../route/AppRouter";
import {
    getLastManagementPageName,
    hasProject,
    hasToken,
    setLastManagementPageName,
    setPathname
} from "../../utils/ConfigurationStorage";
import {openProject, signOut} from "../utils/AuthHelper";
import {MessageBox} from "../utils/MessageBox";
import {getGetOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getSessionUrl} from "../../utils/UrlBuilder";
import NotFoundPage from "../NotFoundPage";
import ProjectsProvider from "../../context/projects/ProjectsProvider";
import ManageUsersProvider from "../../context/users/ManageUsersProvider";
import RolesProvider from "../../context/roles/RolesProvider";
import UserProfile from "../data/UserProfile";
import LeavingLink from "../utils/LeavingLink";
import {whenLeaving} from "../../utils/UnsavedChanges";
import {appBarHeight, CustomAppBar, CustomTabManagement} from "../common/CustomAppBar";

const ProjectsTab = lazy(() => import("./ProjectsTab"));
const UsersTab = lazy(() => import("./UsersTab"));
const AuditLogTab = lazy(() => import("./AuditLogTab"));

export default function _ManagementTabs() {
    document.title = 'Databucket';

    const location = useLocation();
    const tabs = ['projects', 'users', 'audit'];
    const [logged, setLogged] = useState(hasToken());
    // the projects the user can go to, in the user menu
    const [projects, setProjects] = useState(null);
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});

    // also each time the menu opens: the projects and their users are changed here
    const fetchProjects = useCallback(() => {
        fetch(getSessionUrl('projects'), getGetOptions())
            .then(handleErrors)
            .then(setProjects)
            .catch(error => console.log(error));
    }, []);

    useEffect(() => {
        if (logged)
            fetchProjects();
    }, [logged, fetchProjects]);

    const onChangeProject = projectId => whenLeaving(() => openProject(projectId)
        .catch(error => setMessageBox({open: true, severity: 'error', title: 'Error', message: error})));

    const getTabsValue = (pathname) => {
        let value = pathname.split("/").pop();
        let tabName = tabs[0];

        if (tabs.includes(value)) {
            setLastManagementPageName(value);
            tabName = value;
        } else if (tabs.includes(getLastManagementPageName())) {
            tabName = getLastManagementPageName();
        }
        return tabName;
    }

    const handleLogout = () => whenLeaving(() => {
        if (signOut())
            setLogged(hasToken());
    });

    if (!logged) {
        return <Navigate to="/login" replace />;
    }

    setPathname(null);

    return (
        <Stack>
            <CustomAppBar position={"sticky"} sx={{flex: 1}}>
                <Toolbar variant={'dense'} sx={{minHeight: appBarHeight}}>
                    {hasProject() ? (
                        <IconButton
                            color="inherit"
                            edge="start"
                            component={LeavingLink}
                            to={getProjectDataPath()}
                            aria-label="Close"
                            size="large">
                            <CloseIcon/>
                        </IconButton>
                    ) : (<div/>)}

                    <Tabs
                        value={getTabsValue(location.pathname)}
                        variant="scrollable"
                        scrollButtons
                        allowScrollButtonsMobile
                        textColor="secondary"
                        indicatorColor="secondary"
                        sx={{flex: 1}}>
                        <CustomTabManagement label="Projects" value={tabs[0]} component={LeavingLink} to={getManagementProjectsPath()}/>
                        <CustomTabManagement label="Users" value={tabs[1]} component={LeavingLink} to={getManagementUsersPath()}/>
                        <CustomTabManagement label="Audit log" value={tabs[2]} component={LeavingLink} to={getManagementAuditPath()}/>
                    </Tabs>
                    <UserProfile projects={projects} onOpen={fetchProjects} onLogout={handleLogout}
                                 onChangeProject={onChangeProject}/>
                </Toolbar>
            </CustomAppBar>
            <Suspense fallback={<div>Loading...</div>}>
                <ProjectsProvider>
                    <ManageUsersProvider>
                        <RolesProvider>
                            <Routes>
                                <Route path="projects" element={<ProjectsTab />} />
                                <Route path="users" element={<UsersTab />} />
                                <Route path="audit" element={<AuditLogTab />} />
                                <Route path="*" element={<NotFoundPage />} />
                            </Routes>
                        </RolesProvider>
                    </ManageUsersProvider>
                </ProjectsProvider>
            </Suspense>
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </Stack>
    );
}
