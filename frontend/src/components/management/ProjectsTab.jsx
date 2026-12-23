import {AREA_PAGE_HEIGHT} from '../common/CustomAppBar';
import React, {useContext, useMemo, useState} from "react";
import {DeleteSweep, ImportExport} from "@mui/icons-material";
import {Box, Menu, MenuItem} from "@mui/material";
import {getGetOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";
import {getManageProjectMapper} from "../../utils/NullValueMappers";
import ProjectsContext from "../../context/projects/ProjectsContext";
import ManageUsersContext from "../../context/users/ManageUsersContext";
import RolesContext from "../../context/roles/RolesContext";
import ProjectContentDialog from "./ProjectContentDialog";
import DatasetImportDialog from "./DatasetImportDialog";
import {getManagementUsersPath} from "../../route/AppRouter";
import MasterDetail from "../utils/MasterDetail";
import {getUserColumns, linkedTab} from "../utils/LinkedItems";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['publicVisible', 'enabled', 'name', 'description', 'usersIds', 'expirationDate'];
const EMPTY = {name: '', description: '', publicVisible: false, enabled: true, expirationDate: null, usersIds: []};
const DETAILS = [
    {title: 'Id', field: 'id', editable: false, existing: true},
    NAME_FIELD,
    DESCRIPTION_FIELD,
    {title: 'Enabled', field: 'enabled', type: 'boolean', help: 'Users can sign in only to an enabled project.'},
    {title: 'Public', field: 'publicVisible', type: 'boolean',
        help: 'New users can ask for access while registering: its name and description are shown there to anyone.'},
    {title: 'Expiration date', field: 'expirationDate', type: 'datetime', emptyText: 'Never',
        help: 'After it users can\'t sign in to the project. Empty: never.'}
];

const isExpired = ({expirationDate}) => expirationDate != null && Date.parse(expirationDate) < Date.now();

// the projects nobody can sign in to are told apart
const COLUMNS = [{
    title: 'Name', field: 'name', render: project => {
        const state = !project.enabled ? 'disabled' : isExpired(project) ? 'expired' : null;
        return state == null ? project.name
            : <>{project.name}<Box component="span" sx={{color: 'text.secondary', ml: 1}}>({state})</Box></>;
    }
}];
const SEARCH_COLUMNS = [{field: 'id'}, {field: 'name'}, {field: 'description'}];

export default function ProjectsTab() {

    const [contentDialog, setContentDialog] = useState({project: null, mode: null});
    const [datasetProject, setDatasetProject] = useState(null);
    // the import / export menu of a project: {position, project}
    const [datasetMenu, setDatasetMenu] = useState(null);
    const {projects, fetchProjects, addProject, editProject, removeProject} = useContext(ProjectsContext);
    const {users, fetchUsers, notifyUsers} = useContext(ManageUsersContext);
    const {roles, fetchRoles} = useContext(RolesContext);
    useLoaded(projects, fetchProjects);
    useLoaded(users, fetchUsers);
    useLoaded(roles, fetchRoles);

    const {save, refused, showMessage, messageBox} = useItemRequests({
        path: 'manage/projects', fields: FIELDS, getMapper: getManageProjectMapper,
        onAdded: project => {
            addProject(project);
            notifyUsers('PROJECT', project.id, project.usersIds);
        },
        onEdited: project => {
            editProject(project);
            notifyUsers('PROJECT', project.id, project.usersIds);
        }
    });

    const onDatasetImported = (project, dataset, rows) => {
        setDatasetProject(null);
        // the import gives the users of the dataset (created when missing) access to the project: the users of the
        // project and the list of users change on the server
        fetchProjects();
        fetchUsers();
        showMessage('success', `Dataset ${dataset.name} imported into "${project.name}"`, `${rows.toLocaleString()} data rows`);
    };

    // the project as a dataset file (the format of the datasets shipped with Databucket), saved as <name>.json
    const exportDataset = project => {
        fetch(getBaseUrl(`manage/projects/${project.id}/dataset`), getGetOptions())
            .then(response => response.ok ? response.text() : handleErrors(response))
            .then(text => {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
                link.download = `${project.name.replace(/[\\/:*?"<>|]/g, '_')}.json`;
                link.click();
                URL.revokeObjectURL(link.href);
            })
            .catch(error => refused(error).catch(() => undefined));
    };

    // clearing or deleting a project, confirmed in ProjectContentDialog
    const onContentRemoved = project => {
        const deleted = contentDialog.mode === 'delete';
        setContentDialog({project: null, mode: null});
        if (deleted)
            removeProject(project.id);
        else
            editProject({...project, empty: true});
        showMessage('success', `Project "${project.name}" ${deleted ? 'deleted' : 'cleared'}`, '');
    };

    const userColumns = useMemo(() => getUserColumns(roles), [roles]);

    return (
        <>
            <MasterDetail
                title="Projects"
                help="A project is a separate space with its own buckets, settings and users. Users work in one project at a time and see nothing of the others."
                itemName="project"
                tableKey="management-projects"
                height={AREA_PAGE_HEIGHT}
                columns={COLUMNS}
                searchColumns={SEARCH_COLUMNS}
                data={projects}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="usersIds"
                split={['details', 'usersIds']}
                tabs={[
                    detailsTab(DETAILS),
                    linkedTab({field: 'usersIds', label: 'Users', page: getManagementUsersPath, columns: userColumns, data: users,
                        emptyText: 'There are no users in this project.'})
                ]}
                rowActions={[
                    {
                        title: 'Import / Export dataset', icon: ImportExport,
                        onClick: (project, place) => setDatasetMenu({position: {top: place.bottom, left: place.left}, project})
                    },
                    {title: 'Clear project', icon: DeleteSweep, onClick: project => setContentDialog({project, mode: 'clear'})}
                ]}
                onRefresh={() => {
                    fetchProjects();
                    fetchUsers();
                }}
                onSave={save}
                // the dialog asks for the name and deletes
                onDelete={async project => setContentDialog({project, mode: 'delete'})}
                ownQuestion
                whyNotDelete={project => project.empty === true ? null : 'Delete: only an empty project can be deleted, clear it first'}
            />
            {messageBox}
            {/* import only into an empty project, export only of a project with content */}
            <Menu anchorReference="anchorPosition" anchorPosition={datasetMenu?.position}
                  open={datasetMenu != null} onClose={() => setDatasetMenu(null)}>
                <MenuItem disabled={datasetMenu?.project.empty !== true}
                          onClick={() => { setDatasetProject(datasetMenu.project); setDatasetMenu(null); }}>
                    Import dataset…
                </MenuItem>
                <MenuItem disabled={datasetMenu?.project.empty === true}
                          onClick={() => { exportDataset(datasetMenu.project); setDatasetMenu(null); }}>
                    Export dataset
                </MenuItem>
            </Menu>
            <DatasetImportDialog
                project={datasetProject}
                onClose={() => setDatasetProject(null)}
                onDone={onDatasetImported}
            />
            <ProjectContentDialog
                project={contentDialog.project}
                mode={contentDialog.mode}
                onClose={() => setContentDialog({project: null, mode: null})}
                onDone={onContentRemoved}
            />
        </>
    );
}
