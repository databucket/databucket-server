import React, {useContext, useEffect, useMemo, useState} from "react";
import {MessageBox} from "../utils/MessageBox";
import {
    getGetOptions,
    getPostOptions,
    getPutOptions
} from "../../utils/MaterialTableHelper";
import {
    arraysEquals,
    convertNullValuesInObject,
    getArrayLengthStr,
    getSelectedValues,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {DeleteSweep, FolderOpen, ImportExport} from "@mui/icons-material";
import {Menu, MenuItem} from "@mui/material";
import {handleErrors} from "../../utils/FetchHelper";
import ProjectsContext from "../../context/projects/ProjectsContext";
import {
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnDescription,
    getColumnEnabled,
    getColumnExpirationDate,
    getColumnId,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName
} from "../utils/StandardColumns";
import ManageUsersContext from "../../context/users/ManageUsersContext";
import SelectUsersDialog from "../dialogs/SelectUsersDialog";
import RolesContext from "../../context/roles/RolesContext";
import {getManageProjectMapper} from "../../utils/NullValueMappers";
import ProjectContentDialog from "./ProjectContentDialog";
import DatasetImportDialog from "./DatasetImportDialog";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SettingsGrid from "../utils/SettingsGrid";
import {openProject} from "../utils/AuthHelper";
import {getUsername} from "../../utils/ConfigurationStorage";

export default function ProjectsTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const [contentDialog, setContentDialog] = useState({project: null, mode: null});
    const [datasetProject, setDatasetProject] = useState(null);
    // the import / export menu of a row: {position, project}
    const [datasetMenu, setDatasetMenu] = useState(null);
    const {projects, fetchProjects, addProject, editProject, removeProject} = useContext(ProjectsContext);
    const {users, fetchUsers, notifyUsers} = useContext(ManageUsersContext);
    const {roles, fetchRoles} = useContext(RolesContext);
    const changeableFields = ['id', 'publicVisible', 'enabled', 'name', 'description', 'usersIds', 'expirationDate'];
    const projectSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']}
    };

    useEffect(() => {
        if (users == null) {
            fetchUsers();
        }
    }, [users, fetchUsers]);

    useEffect(() => {
        if (projects == null) {
            fetchProjects();
        }
    }, [projects, fetchProjects]);

    useEffect(() => {
        if (roles == null) {
            fetchRoles();
        }
    }, [roles, fetchRoles]);

    // why the signed-in user can't go to the project (the server checks the same), or null
    const signedInUser = useMemo(() => users?.find(({username}) => username === getUsername()), [users]);
    const whyNotOpened = project => {
        if (signedInUser != null && !(project.usersIds ?? []).includes(signedInUser.id))
            return 'To open the project, add yourself to its users';
        if (project.enabled !== true)
            return "The project is disabled, it can't be opened";
        if (project.expirationDate != null && new Date(project.expirationDate) < new Date())
            return "The project expired, it can't be opened";
        return null;
    }

    const onDatasetImported = (project, dataset, rows) => {
        setDatasetProject(null);
        // the import gives the users of the dataset (created when missing) access to the project: the users of the
        // project and the list of users change on the server
        fetchProjects();
        fetchUsers();
        setMessageBox({
            open: true,
            severity: 'success',
            title: `Dataset ${dataset.name} imported into "${project.name}"`,
            message: `${rows.toLocaleString()} data rows`
        });
    }

    // the project as a dataset file (the format of the datasets shipped with Databucket), saved as <name>.json
    const exportDataset = (project) => {
        fetch(getBaseUrl(`manage/projects/${project.id}/dataset`), getGetOptions())
            .then(response => response.ok ? response.text() : handleErrors(response))
            .then(text => {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(new Blob([text], {type: 'application/json'}));
                link.download = `${project.name.replace(/[\\/:*?"<>|]/g, '_')}.json`;
                link.click();
                URL.revokeObjectURL(link.href);
            })
            .catch(error => setMessageBox({open: true, severity: 'error', title: 'Error', message: error}));
    }

    // clearing or deleting a project, confirmed in ProjectContentDialog
    const onContentRemoved = (project) => {
        const deleted = contentDialog.mode === 'delete';
        setContentDialog({project: null, mode: null});
        if (deleted)
            removeProject(project.id);
        else
            editProject({...project, empty: true});
        setMessageBox({
            open: true,
            severity: 'success',
            title: deleted ? `Project "${project.name}" deleted` : `Project "${project.name}" cleared`,
            message: ''
        });
    }

    const tableColumns = useMemo(() => [
        getColumnId(),
        {
            title: 'Public',
            field: 'publicVisible',
            type: 'boolean'
        },
        getColumnEnabled(),
        getColumnName(),
        getColumnDescription('20%'),
        getColumnExpirationDate(),
        {
            title: 'Users', field: 'usersIds', filtering: false, searchable: false, sorting: false,
            render: rowData => getArrayLengthStr(rowData['usersIds']),
            editComponent: props => (
                <SelectUsersDialog
                    users={users != null ? users : []}
                    roles={roles != null ? roles : []}
                    rowData={props.rowData}
                    onChange={props.onChange}
                />
            )
        },
        getColumnCreatedAt(),
        getColumnCreatedBy(),
        getColumnModifiedAt(),
        getColumnModifiedBy()
    ], [users, roles]);

    return (
        <div>
            <SettingsGrid
                title='Projects'
                tableKey='management-projects'
                columns={tableColumns}
                data={projects}
                height='calc(100vh - 48px)' // under the toolbar with the tabs
                onRefresh={() => fetchProjects()}
                rowActions={[
                    {
                        title: 'Open project',
                        icon: FolderOpen,
                        disabledReason: whyNotOpened,
                        onClick: project => openProject(project.id)
                            .catch(error => setMessageBox({open: true, severity: 'error', title: 'Error', message: error}))
                    },
                    {
                        title: 'Import / Export dataset',
                        icon: ImportExport,
                        afterEdit: true,
                        onClick: (project, event) => {
                            const button = event.currentTarget.getBoundingClientRect();
                            setDatasetMenu({position: {top: button.bottom, left: button.left}, project});
                        }
                    },
                    {
                        title: 'Clear project',
                        icon: DeleteSweep,
                        afterEdit: true,
                        onClick: project => setContentDialog({project, mode: 'clear'})
                    }
                ]}
                deleteText='Delete this empty project?'
                editable={{
                    onRowAdd: newData =>
                        new Promise((resolve, reject) => {
                            let message = validateItem(newData, projectSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'warning',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            fetch(getBaseUrl('manage/projects'), getPostOptions(newData))
                            .then(handleErrors)
                            .catch(error => {
                                reject();
                                setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                            })
                            .then((project) => {
                                if (project != null) {
                                    addProject(convertNullValuesInObject(project, getManageProjectMapper()));
                                    notifyUsers('PROJECT', project.id, project['usersIds']);
                                    resolve();
                                }
                            });
                        }),

                    onRowUpdate: (newData, oldData) =>
                        new Promise((resolve, reject) => {

                            if (!isItemChanged(oldData, newData, changeableFields)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'info',
                                    title: 'Nothing changed',
                                    message: ''
                                });
                                reject();
                                return;
                            }

                            let message = validateItem(newData, projectSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            const payload = getSelectedValues(newData, changeableFields);

                            fetch(getBaseUrl('manage/projects'), getPutOptions(payload))
                            .then(handleErrors)
                            .catch(error => {
                                setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                reject();
                            })
                            .then((project) => {
                                if (project != null) {
                                    editProject(convertNullValuesInObject(project, getManageProjectMapper()));
                                    if (!arraysEquals(newData, oldData, 'usersIds')) {
                                        notifyUsers('PROJECT', project.id, project['usersIds']);
                                    }
                                    resolve();
                                }
                            });
                        }),

                    // only an empty project can be deleted: clear it first (the row action next to it)
                    isDeletable: rowData => rowData.empty === true,
                    // the table only opens the dialog, which asks for the name and deletes
                    onRowDelete: oldData =>
                        new Promise((resolve) => {
                            setContentDialog({project: oldData, mode: 'delete'});
                            resolve();
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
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
        </div>
    )
}
