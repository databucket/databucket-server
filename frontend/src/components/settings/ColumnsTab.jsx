import React, {useContext, useEffect, useMemo, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {
    getDeleteOptions,
    getPostOptions,
    getPutOptions
} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {
    convertNullValuesInObject,
    getArrayLengthStr,
    getClassById,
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
import {getColumnsMapper} from "../../utils/NullValueMappers";
import ColumnsContext from "../../context/columns/ColumnsContext";
import EditColumnsDialog from "../dialogs/EditColumnsDialog";
import CloneIcon from '@mui/icons-material/ViewStream'
import {getBaseUrl} from "../../utils/UrlBuilder";
import ClassesContext from "../../context/classes/ClassesContext";
import SettingsGrid from "../utils/SettingsGrid";

const NO_COLUMNS = [];

export default function ColumnsTab() {

    const [messageBox, setMessageBox] = useState(
        {open: false, severity: 'error', title: '', message: ''});
    const classesContext = useContext(ClassesContext);
    const {classes, fetchClasses, classesLookup} = classesContext;
    const columnsContext = useContext(ColumnsContext);
    const {
        columns,
        fetchColumns,
        addColumns,
        editColumns,
        removeColumns
    } = columnsContext;
    const changeableFields = ['name', 'description', 'configuration',
        'classId'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']}
    };

    useEffect(() => {
        if (classes == null) {
            fetchClasses();
        }
    }, [classes, fetchClasses]);

    useEffect(() => {
        if (columns == null) {
            fetchColumns();
        }
    }, [columns, fetchColumns]);
    const cloneItem = (rowData) => {
        fetch(getBaseUrl('columns'), getPostOptions(rowData))
        .then(handleErrors)
        .catch(error => {
            setMessageBox({
                open: true,
                severity: 'error',
                title: 'Error',
                message: error
            });
        })
        .then((columns) => {
            if (columns != null) {
                addColumns(
                    convertNullValuesInObject(columns, getColumnsMapper()));
            }
        });
    }

    const tableColumns = useMemo(() => [
        getColumnName(),
        getColumnDescription(),
        getColumnClass(classesLookup ?? {}, 'Class support'),
        {
            title: 'Columns',
            field: 'configuration',
            filtering: false,
            searchable: false,
            sorting: false,
            initialEditValue: {fields: [], columns: []},
            render: rowData => getArrayLengthStr(
                rowData['configuration']['columns']),
            editComponent: props => (
                <EditColumnsDialog
                    configuration={props.rowData.configuration
                    != null ? props.rowData.configuration : {
                        fields: [],
                        columns: []
                    }}
                    dataClass={getClassById(classes,
                        props.rowData.classId)}
                    name={props.rowData.name != null
                        ? props.rowData.name : ''}
                    onChange={props.onChange}
                />
            )
        },
        getColumnCreatedBy(),
        getColumnCreatedAt(),
        getColumnModifiedBy(),
        getColumnModifiedAt()
    ], [classes, classesLookup]);

    return (
        <div>
            <SettingsGrid
                title='Columns'
                tableKey={getProjectTableKey('settings-columns')}
                columns={tableColumns}
                data={columns ?? NO_COLUMNS}
                height='100vh'
                onRefresh={() => fetchColumns()}
                rowActions={[{title: 'Duplicate', icon: CloneIcon, onClick: cloneItem}]}
                editable={{
                    // the added row goes into the list, so not before it is loaded
                    onRowAdd: columns == null ? undefined : newData =>
                        new Promise((resolve, reject) => {
                            let message = validateItem(newData,
                                fieldsSpecification);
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

                            fetch(getBaseUrl('columns'),
                                getPostOptions(newData))
                            .then(handleErrors)
                            .catch(error => {
                                reject();
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'Error',
                                    message: error
                                });
                            })
                            .then((columns) => {
                                if (columns != null) {
                                    addColumns(
                                        convertNullValuesInObject(columns,
                                            getColumnsMapper()));
                                    resolve();
                                }
                            });
                        }),

                    onRowUpdate: (newData, oldData) =>
                        new Promise((resolve, reject) => {
                            if (!isItemChanged(oldData, newData,
                                changeableFields)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'info',
                                    title: 'Nothing changed',
                                    message: ''
                                });
                                reject();
                                return;
                            }

                            let message = validateItem(newData,
                                fieldsSpecification);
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

                            fetch(getBaseUrl('columns'), getPutOptions(newData))
                            .then(handleErrors)
                            .catch(error => {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'Error',
                                    message: error
                                });
                                reject();
                            })
                            .then((columns) => {
                                if (columns != null) {
                                    editColumns(
                                        convertNullValuesInObject(columns,
                                            getColumnsMapper()));
                                    resolve();
                                }
                            });
                        }),

                    onRowDelete: oldData =>
                        new Promise((resolve, reject) => {
                            setTimeout(() => {
                                let e = false;
                                fetch(getBaseUrl(`columns/${oldData.id}`),
                                    getDeleteOptions())
                                .then(handleErrors)
                                .catch(error => {
                                    e = true;
                                    if (error.includes(
                                        'already used by items')) {
                                        setMessageBox({
                                            open: true,
                                            severity: 'warning',
                                            title: 'Item can not be removed',
                                            message: error
                                        });
                                    } else {
                                        setMessageBox({
                                            open: true,
                                            severity: 'error',
                                            title: 'Error',
                                            message: error
                                        });
                                    }
                                    reject();
                                })
                                .then(() => {
                                    if (!e) {
                                        removeColumns(oldData.id);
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
