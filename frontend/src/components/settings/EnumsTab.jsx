import MaterialTable from '@material-table/core';
import React, {useContext, useEffect, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import useTableState from "../../utils/TableState";
import {selectCellText} from "../../utils/TableCellSelect";
import {Refresh} from "@mui/icons-material";
import {useTheme} from "@mui/material";
import {
    getDeleteOptions,
    getPageSizeOptions,
    getPostOptions,
    getPutOptions,
    getSettingsTableHeight,
    getTableHeaderBackgroundColor,
    getTableRowBackgroundColor
} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {
    convertNullValuesInObject,
    getArrayLengthStr,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import {
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnDescription,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName
} from "../utils/StandardColumns";
import {getEnumMapper} from "../../utils/NullValueMappers";
import EditEnumDialog from "../dialogs/EditEnumDialog";
import EnumsContext from "../../context/enums/EnumsContext";
import {getBaseUrl} from "../../utils/UrlBuilder";
import TableContainer from "../utils/TableContainer";

const EditEnumComponent = props => (
    <EditEnumDialog
        name={props.rowData['name'] != null ? props.rowData['name'] : ''}
        iconsEnabled={props.rowData['iconsEnabled'] === true || props.rowData['iconsEnabled'] === 'true'}
        items={props.rowData['items'] != null ? props.rowData['items'] : []}
        onChange={props.onChange}
    />
)

export default function EnumsTab() {

    const theme = useTheme();
    const tableRef = React.createRef();
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const tableState = useTableState(getProjectTableKey('settings-enums'));
    const enumsContext = useContext(EnumsContext);
    const {enums, fetchEnums, addEnum, editEnum, removeEnum} = enumsContext;
    const changeableFields = ['name', 'description', 'iconsEnabled', 'items'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min1', 'max30']},
        description: {title: 'Description', check: ['max250']},
        items: {title: 'Items', check: ['notEmpty', 'custom-check-enum-items']}
    };

    useEffect(() => {
        if (enums == null)
            fetchEnums();
    }, [enums, fetchEnums]);

    return (
        <div onDoubleClick={selectCellText}>
            <MaterialTable
                title='Enums'
                tableRef={tableRef}
                columns={tableState.columns([
                    getColumnName(),
                    getColumnDescription(),
                    {
                        title: 'Icons enabled',
                        field: 'iconsEnabled',
                        type: 'boolean',
                        initialEditValue: false
                    },
                    {
                        title: 'Items', field: 'items',
                        render: rowData => getArrayLengthStr(rowData['items']),
                        editComponent: EditEnumComponent
                    },
                    getColumnCreatedBy(),
                    getColumnCreatedAt(),
                    getColumnModifiedBy(),
                    getColumnModifiedAt()
                ])}
                data={tableState.data(enums != null ? enums : [])}
                key={tableState.key}
                {...tableState.callbacks}
                options={{
                    ...tableState.options,
                    pageSizeOptions: getPageSizeOptions(),
                    paginationType: 'stepped',
                    actionsColumnIndex: -1,
                    maxColumnSort: 1,
                    search: true,
                    filtering: tableState.filtering,
                    debounceInterval: 700,
                    padding: 'dense',
                    headerStyle: {
                        position: 'sticky',
                        top: 0,
                        backgroundColor: getTableHeaderBackgroundColor(theme),
                        zIndex: 2
                    },
                    cellStyle: {whiteSpace: 'nowrap'},
                    maxBodyHeight: getSettingsTableHeight(),
                    minBodyHeight: getSettingsTableHeight(),
                    rowStyle: rowData => ({backgroundColor: getTableRowBackgroundColor(rowData, theme)})
                }}
                components={{
                    Container: TableContainer
                }}
                actions={[
                    {
                        icon: Refresh,
                        tooltip: 'Refresh',
                        isFreeAction: true,
                        onClick: () => fetchEnums()
                    },
                    {
                        icon: tableState.filterIcon,
                        tooltip: 'Enable/disable filter',
                        isFreeAction: true,
                        onClick: tableState.toggleFiltering
                    }
                ]}
                editable={{
                    // the added row goes into the list, so not before it is loaded
                    onRowAdd: enums == null ? undefined : newData =>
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

                            fetch(getBaseUrl('enums'), getPostOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    reject();
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                })
                                .then((enumItem) => {
                                    if (enumItem != null) {
                                        addEnum(convertNullValuesInObject(enumItem, getEnumMapper()));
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

                            fetch(getBaseUrl('enums'), getPutOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((enumItem) => {
                                    if (enumItem != null) {
                                        editEnum(convertNullValuesInObject(enumItem, getEnumMapper()));
                                        resolve();
                                    }
                                });
                        }),

                    onRowDelete: oldData =>
                        new Promise((resolve, reject) => {
                            setTimeout(() => {
                                let e = false;
                                fetch(getBaseUrl(`enums/${oldData.id}`), getDeleteOptions())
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
                                            removeEnum(oldData.id);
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
