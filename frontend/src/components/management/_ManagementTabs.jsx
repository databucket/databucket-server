import React, {Suspense, lazy} from 'react';
import {Navigate, Route, Routes, useLocation} from "react-router-dom";
import {managementPages as pages} from "./ManagementPages";
import {
    getLastManagementPageName,
    hasToken,
    setLastManagementPageName,
    setPathname
} from "../../utils/ConfigurationStorage";
import NotFoundPage from "../NotFoundPage";
import ProjectsProvider from "../../context/projects/ProjectsProvider";
import ManageUsersProvider from "../../context/users/ManageUsersProvider";
import RolesProvider from "../../context/roles/RolesProvider";
import AreaShell from "../common/AreaShell";

const ProjectsTab = lazy(() => import("./ProjectsTab"));
const UsersTab = lazy(() => import("./UsersTab"));
const AuditLogTab = lazy(() => import("./AuditLogTab"));


export default function _ManagementTabs() {
    document.title = 'Databucket';

    const location = useLocation();
    const tabs = pages().map(({value}) => value);

    const getTabsValue = (pathname) => {
        // the page: the part after /management/ (an id of the chosen item may follow it)
        const parts = pathname.split("/");
        let value = parts[parts.indexOf("management") + 1];
        let tabName = tabs[0];

        if (tabs.includes(value)) {
            setLastManagementPageName(value);
            tabName = value;
        } else if (tabs.includes(getLastManagementPageName())) {
            tabName = getLastManagementPageName();
        }
        return tabName;
    }

    if (!hasToken()) {
        return <Navigate to="/login" replace />;
    }

    setPathname(null);

    return (
        <AreaShell area="management" title="Management" value={getTabsValue(location.pathname)} pages={pages()}>
            <Suspense fallback={<div>Loading...</div>}>
                <ProjectsProvider>
                    <ManageUsersProvider>
                        <RolesProvider>
                            <Routes>
                                <Route path="projects/:itemId?" element={<ProjectsTab />} />
                                <Route path="users/:itemId?" element={<UsersTab />} />
                                <Route path="audit" element={<AuditLogTab />} />
                                <Route path="*" element={<NotFoundPage />} />
                            </Routes>
                        </RolesProvider>
                    </ManageUsersProvider>
                </ProjectsProvider>
            </Suspense>
        </AreaShell>
    );
}
