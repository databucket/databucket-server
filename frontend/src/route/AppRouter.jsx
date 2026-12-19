import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import LoginPage from '../components/public/LoginPage';
import NotFoundPage from '../components/NotFoundPage';
import PublicRoute from './PublicRoute'
import ProjectRoute from './ProjectRoute'
import ManagementRoute from './ManagementRoute';
import _ManagementTabs from "../components/management/_ManagementTabs";
import ChangePasswordPage from "../components/public/ChangePasswordPage";
import { getActiveProjectId, hasProject, setPathname } from "../utils/ConfigurationStorage";
import _ProjectRouteInternal from "../components/data/_ProjectRouteInternal";
import ChangePasswordRoute from "./ChangePasswordRoute";
import { getContextPath } from "../utils/UrlBuilder";
import ForgotPasswordPage from "../components/public/ForgotPasswordPage";
import SignUpPage from "../components/public/SignUpPage";
import ConfirmationPage from "../components/public/ConfirmationPage";
import FaviconRefresh from "./FaviconRefresh";

export default function AppRouter() {

    // initial browser url without context path, opened after signing in; the return from single sign-on
    // (/login/sso) loads the app again and must not replace the page a link led to
    const pathname = window.location.pathname.replace(getContextPath(), "");
    if (pathname !== "/login/sso")
        setPathname(pathname);

    return (
        <BrowserRouter basename={getContextPath()}>
            <FaviconRefresh />
            <Routes>
                <Route path='/' element={<Navigate to={getProjectDataPath()} replace />} />
                <Route path="/login" element={<PublicRoute restricted={true}><LoginPage /></PublicRoute>} />
                <Route path="/login/sso" element={<PublicRoute restricted={true}><LoginPage /></PublicRoute>} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/sign-up" element={<SignUpPage />} />
                <Route path="/confirmation/*" element={<ConfirmationPage />} />
                <Route path="/change-password" element={<ChangePasswordRoute><ChangePasswordPage /></ChangePasswordRoute>} />
                <Route path="/management/*" element={<ManagementRoute><_ManagementTabs /></ManagementRoute>} />
                <Route path="/project/*" element={<ProjectRoute><_ProjectRouteInternal /></ProjectRoute>} />
                <Route path="*" element={<PublicRoute><NotFoundPage /></PublicRoute>} />
            </Routes>
        </BrowserRouter>
    );
}

export const getProjectDataPath = () => {
    return hasProject() ? `/project/${getActiveProjectId()}` : '/login'
}

export const getGivenProjectDataPath = (projectId) => {
    return `/project/${projectId}`;
}

export const getProjectSettingsPath = () => {
    return hasProject() ? `/project/${getActiveProjectId()}/settings` : '/login'
}

export const getManagementProjectsPath = () => {
    return '/management/projects';
}

export const getManagementUsersPath = () => {
    return '/management/users';
}

export const getManagementAuditPath = () => {
    return '/management/audit';
}

export const getManagementTemplatesPath = () => {
    return '/management/templates';
}

export const getManagementDataPath = () => {
    return '/management/data';
}

export const getManagementLogsPath = () => {
    return '/management/logs';
}

export const getDirectDataPath = (bucket, dataId) => {
    return `${window.location.origin}${getContextPath()}/project/${getActiveProjectId()}/bucket/${encodeURIComponent(bucket)}/data/${dataId}`;
}
