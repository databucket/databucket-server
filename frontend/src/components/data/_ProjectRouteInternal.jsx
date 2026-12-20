import React from 'react';
import {Navigate, Routes, Route} from "react-router-dom";
import _ProjectSettingsTabs from "../settings/_ProjectSettingsTabs";
import {getProjectSettingsPath} from "../../route/AppRouter";
import ProjectDataWrapper from "./_ProjectDataWrapper";
import NotFoundPage from "../NotFoundPage";

export default function _ProjectRouteInternal() {

    return (
        <Routes>
            <Route path=":projectId/settings" element={<Navigate to={getProjectSettingsPath()} replace />} />
            <Route path=":projectId/settings/*" element={<_ProjectSettingsTabs />} />
            {/* a row: the table of its bucket with the details of the row open (and the JSON path) */}
            <Route path=":projectId/bucket/:bucketName/data/:dataId/:jsonPath" element={<ProjectDataWrapper />} />
            <Route path=":projectId/bucket/:bucketName/data/:dataId" element={<ProjectDataWrapper />} />
            <Route path=":projectId/bucket/:bucketName" element={<ProjectDataWrapper />} />
            <Route path=":projectId" element={<ProjectDataWrapper />} />
            <Route path="*" element={<NotFoundPage />} />
        </Routes>
    )
}
