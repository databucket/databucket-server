import React, {useContext, useEffect, useMemo, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import CloneIcon from '@mui/icons-material/ViewStream';
import {
    getDeleteOptions,
    getPostOptions,
    getPutOptions
} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {
    convertNullValuesInObject,
    getClassById,
    getObjectLengthStr,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import {
    getColumnClass,
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnDescription,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName
} from "../utils/StandardColumns";
import {getFiltersMapper} from "../../utils/NullValueMappers";
import FiltersContext from "../../context/filters/FiltersContext";
import EditFilterRulesDialog from "../dialogs/EditFilterRulesDialog";
import ClassesContext from "../../context/classes/ClassesContext";
import TagsContext from "../../context/tags/TagsContext";
import UsersContext from "../../context/users/UsersContext";
import {getBaseUrl} from "../../utils/UrlBuilder";
import EnumsContext from "../../context/enums/EnumsContext";
import SettingsGrid from "../utils/SettingsGrid";

const NO_FILTERS = [];

export default function FiltersTab() {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const classesContext = useContext(ClassesContext);
    const {classes, fetchClasses, classesLookup} = classesContext;
    const tagsContext = useContext(TagsContext);
    const {tags, fetchTags} = tagsContext;
    const usersContext = useContext(UsersContext);
    const {users, fetchUsers} = usersContext;
    const enumsContext = useContext(EnumsContext);
    const {enums, fetchEnums} = enumsContext;
    const filtersContext = useContext(FiltersContext);
    const {filters, fetchFilters, addFilter, editFilter, removeFilter} = filtersContext;
    const changeableFields = ['name', 'description', 'classId', 'configuration'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']}
    };

    useEffect(() => {
        if (filters == null)
            fetchFilters();
    }, [filters, fetchFilters]);

    useEffect(() => {
        if (classes == null)
            fetchClasses();
    }, [classes, fetchClasses]);

    useEffect(() => {
        if (tags == null)
            fetchTags();
    }, [tags, fetchTags]);

    useEffect(() => {
        if (enums == null)
            fetchEnums();
    }, [enums, fetchEnums]);

    useEffect(() => {
        if (users == null)
            fetchUsers();
    }, [users, fetchUsers]);
    const cloneItem = (rowData) => {
        fetch(getBaseUrl('filters'), getPostOptions(rowData))
            .then(handleErrors)
            .catch(error => {
                setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
            })
            .then((filters) => {
                if (filters != null) {
                    addFilter(convertNullValuesInObject(filters, getFiltersMapper()));
                }
            });
    }

    const tableColumns = useMemo(() => [
        getColumnName(),
        getColumnDescription(),
        getColumnClass(classesLookup ?? {}, 'Class support'),
        {
            title: 'Rules',
            field: 'configuration',
            filtering: false,
            searchable: false,
            sorting: false,
            initialEditValue: {properties: [], logic: null},
            render: rowData => getObjectLengthStr(rowData['configuration']),
            editComponent: props => (
                <EditFilterRulesDialog
                    configuration={props.rowData.configuration}
                    name={props.rowData.name != null ? props.rowData.name : ''}
                    dataClass={getClassById(classes, props.rowData.classId)}
                    tags={tags}
                    users={users}
                    onChange={props.onChange}
                />
            )
        },
        getColumnCreatedBy(),
        getColumnCreatedAt(),
        getColumnModifiedBy(),
        getColumnModifiedAt()
    ], [classes, classesLookup, tags, users]);

    return (
        <div>
            <SettingsGrid
                title='Filters'
                tableKey={getProjectTableKey('settings-filters')}
                columns={tableColumns}
                data={filters ?? NO_FILTERS}
                height='100vh'
                onRefresh={() => fetchFilters()}
                rowActions={[{title: 'Clone', icon: CloneIcon, onClick: cloneItem}]}
                editable={{
                    // the added row goes into the list, so not before it is loaded
                    onRowAdd: filters == null ? undefined : newData =>
                        new Promise((resolve, reject) => {
                            let message = validateItem(newData, fieldsSpecification);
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

                            fetch(getBaseUrl('filters'), getPostOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    reject();
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                })
                                .then((filter) => {
                                    if (filter != null) {
                                        addFilter(convertNullValuesInObject(filter, getFiltersMapper()));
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

                            let message = validateItem(newData, fieldsSpecification);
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

                            fetch(getBaseUrl('filters'), getPutOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((filter) => {
                                    if (filter != null) {
                                        editFilter(convertNullValuesInObject(filter, getFiltersMapper()));
                                        resolve();
                                    }
                                });
                        }),

                    onRowDelete: oldData =>
                        new Promise((resolve, reject) => {
                            setTimeout(() => {
                                let e = false;
                                fetch(getBaseUrl(`filters/${oldData.id}`), getDeleteOptions())
                                    .then(handleErrors)
                                    .catch(error => {
                                        e = true;
                                        if (error.includes('already used by items'))
                                            setMessageBox({
                                                open: true,
                                                severity: 'warning',
                                                title: 'Item can not be removed',
                                                message: error
                                            });
                                        else
                                            setMessageBox({
                                                open: true,
                                                severity: 'error',
                                                title: 'Error',
                                                message: error
                                            });
                                        reject();
                                    })
                                    .then(() => {
                                        if (!e) {
                                            removeFilter(oldData.id);
                                            resolve();
                                        }
                                    });

                            }, 100);
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </div>
    );
}
