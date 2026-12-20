import {
    FactCheck as AuditIcon,
    FolderOpen as ProjectsIcon,
    People as UsersIcon
} from "@mui/icons-material";
import {
    getManagementProjectsPath,
    getManagementUsersPath,
    getManagementAuditPath
} from "../../route/AppRouter";

// a function: AppRouter imports this file, so its paths are not ready while it loads
export const managementPages = () => [
    {value: 'projects', label: 'Projects', icon: ProjectsIcon, to: getManagementProjectsPath()},
    {value: 'users', label: 'Users', icon: UsersIcon, to: getManagementUsersPath()},
    {value: 'audit', label: 'Audit log', icon: AuditIcon, to: getManagementAuditPath()}
];
