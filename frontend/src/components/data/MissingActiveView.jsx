import React from 'react';
import {useNavigate} from "react-router-dom";
import {Button} from "@mui/material";
import {LockOutlined, Settings, ViewListOutlined} from "@mui/icons-material";
import {hasAdminRole} from "../../utils/ConfigurationStorage";
import {getProjectSettingsPath} from "../../route/AppRouter";
import EmptyDataState, {AppPath} from "./EmptyDataState";

/**
 * Shown instead of the data when the bucket has no view the user can open: none is assigned to the bucket (or its
 * class) or none is given to the user. An admin does both in Settings > Views; a member is pointed to the admins.
 */
export default function MissingActiveView() {
    const navigate = useNavigate();

    if (hasAdminRole())
        return <EmptyDataState
            icon={<ViewListOutlined color="action" sx={{fontSize: 56}}/>}
            title="No view of this bucket to show"
            text={<>
                A view shows the data of a bucket. Create one in <AppPath>Settings → Views</AppPath> and assign it to
                this bucket or to its class. Access to a view is given there too: to users, to teams, or to everyone
                with a role.
            </>}
            action={<Button variant="contained" startIcon={<Settings/>}
                            onClick={() => navigate(getProjectSettingsPath() + '/views')}>
                Open Settings
            </Button>}/>;

    return <EmptyDataState
        icon={<LockOutlined color="action" sx={{fontSize: 56}}/>}
        title="You have no access to any view of this bucket yet"
        text="Views are given by an admin of this project in Settings, to you directly, to your team or to your role."/>;
}
