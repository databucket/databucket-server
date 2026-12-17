import {getListHeight, movedRow, removeRow, replaceRow} from "../../utils/TableHelper";
import SelectEnumDialog from "../dialogs/SelectEnumDialog";
import {isItemChanged, uuidV4, validateItem} from "../../utils/JsonHelper";
import ListGrid from "./ListGrid";
import React, {useEffect, useState} from "react";
import {MessageBox} from "./MessageBox";
import PropTypes from "prop-types";

PropertiesTable.propTypes = {
    data: PropTypes.array.isRequired,
    enums: PropTypes.array.isRequired,
    title: PropTypes.string,
    onChange: PropTypes.func.isRequired,
    // the height comes from this parent, or is given
    parentContentRef: PropTypes.object,
    height: PropTypes.string,
    readOnly: PropTypes.bool,
    // uuids of the properties in use
    used: PropTypes.array,
    // paths of the properties of the class: they would come back
    ofClass: PropTypes.array
};

export default function PropertiesTable(props) {

    const [messageBox, setMessageBox] = useState(
        {open: false, severity: 'error', title: '', message: ''});
    const data = props.data;
    const enums = props.enums;
    const changeableFields = ['title', 'path', 'type', 'enumId'];
    const fieldsSpecification = {
        title: {title: 'Title', check: ['notEmpty', 'min1', 'max30']},
        path: {title: 'Path', check: ['notEmpty', 'validJsonPath']},
        type: {title: 'Type', check: ['validClassPropertyType']}
    };

    // This timeout allows to set dialog size before first rendering
    const [delay, setDelay] = useState(props.height == null);
    useEffect(() => {
        setTimeout(() => setDelay(false), 1)
    }, []);

    const setData = (newData) => {
        props.onChange(newData);
    }

    const allowEnum = (rowData) => {
        return rowData.type === 'select';
    }

    const getEnumName = (rowData) => {
        if (allowEnum(rowData)) {
            const found = props.enums.find(en => en.id === rowData['enumId']);
            if (found) {
                return found.name;
            }
        }
        return '';
    }

    return !delay && (
        <div style={{height: props.height}}>
            <ListGrid
                title={props.title}
                height={props.height ?? getListHeight(props.parentContentRef)}
                readOnly={props.readOnly}
                onMoveRow={(from, to) => setData(movedRow(data, from, to))}
                columns={[
                    {
                        title: 'Title',
                        field: 'title',
                        type: 'string',
                        emptyValue: '',
                        initialEditValue: ''
                    },
                    {
                        title: 'Path',
                        field: 'path',
                        type: 'string',
                        emptyValue: '',
                        initialEditValue: ''
                    },
                    {
                        title: 'Type',
                        field: 'type',
                        lookup: {
                            'string': 'String',
                            'numeric': 'Numeric',
                            'datetime': 'Datetime',
                            'date': 'Date',
                            'time': 'Time',
                            'boolean': 'Boolean',
                            'select': 'Enum',
                        },
                        initialEditValue: 'string'
                    },
                    {
                        title: 'Enum',
                        field: 'enumId',
                        searchable: false,
                        render: rowData => getEnumName(rowData),
                        editComponent: props => allowEnum(props.rowData) ? (
                            <SelectEnumDialog
                                enums={enums}
                                rowData={props.rowData}
                                onChange={props.onChange}
                            />
                        ) : <div/>
                    }
                ]}
                data={data}
                editable={{
                    onRowAdd: newData =>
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

                            newData['uuid'] = uuidV4();

                            setData([...data, newData]);
                            resolve();
                        }),
                    onRowUpdate: (newData, oldData, index) =>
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

                            setData(replaceRow(data, index, newData));
                            resolve();
                        }),
                    onRowDelete: (oldData, index) =>
                        new Promise((resolve, reject) => {
                            if (props.used != null && props.used.includes(
                                oldData.uuid)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'The property can not be removed',
                                    message: 'This property is used!'
                                });
                                reject();
                            } else if (props.ofClass != null && props.ofClass.includes(oldData.path)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'The property can not be removed',
                                    message: 'It is a property of the class.'
                                });
                                reject();
                            } else {
                                setData(removeRow(data, index));
                                resolve();
                            }
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </div>
    );
};

export const mergeProperties = (properties, dataClass) => {
    let newProperties = properties != null ? properties : [];

    if (dataClass != null && dataClass.configuration != null) {
        dataClass.configuration.forEach(property => {
            if (!newProperties.find(f => f.path === property.path)) {
                newProperties = [...newProperties, property];
            }
        });
    }
    return newProperties;
}
