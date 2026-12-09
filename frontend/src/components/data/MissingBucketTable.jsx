import React from 'react';
import {useNavigate} from "react-router-dom";
import {Button} from "@mui/material";
import {Inventory2Outlined, LockOutlined, Settings, Visibility} from "@mui/icons-material";
import {hasAdminRole} from "../../utils/ConfigurationStorage";
import {getProjectSettingsPath} from "../../route/AppRouter";
import OverviewDialog from "../dialogs/OverviewDialog";
import EmptyDataState, {AppPath} from "./EmptyDataState";

/**
 * Shown instead of the data when the user sees no bucket: the project has none yet or none is given to the user (the
 * list can't tell). An admin creates buckets and gives access in Settings > Buckets; a member is pointed to the admins
 * and to the Overview, where the access to a bucket can be asked for.
 */
export default function MissingBucketTable() {
    const navigate = useNavigate();

    if (hasAdminRole())
        return <EmptyDataState
            icon={<Inventory2Outlined color="action" sx={{fontSize: 56}}/>}
            title="No buckets to show"
            text={<>
                Create a bucket in <AppPath>Settings → Buckets</AppPath>. Access to a bucket is given there too: to
                users, to teams, or to everyone with a role.
            </>}
            action={<Button variant="contained" startIcon={<Settings/>}
                            onClick={() => navigate(getProjectSettingsPath() + '/buckets')}>
                Open Settings
            </Button>}/>;

    return <EmptyDataState
        icon={<LockOutlined color="action" sx={{fontSize: 56}}/>}
        title="You have no access to any bucket yet"
        text="Access to buckets is given by an admin of this project in Settings, to you directly, to your team or to your role."
        action={<OverviewDialog button={open =>
            <Button variant="outlined" startIcon={<Visibility/>} onClick={open}>
                Show overview
            </Button>}/>}/>;
}
