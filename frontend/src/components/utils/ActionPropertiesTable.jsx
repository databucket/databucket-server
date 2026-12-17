import {getListHeight, movedRow, removeRow, replaceRow} from "../../utils/TableHelper";
import {
    convertPropertiesDates,
    getPropertyByUuid,
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import ListGrid from "./ListGrid";
import ActionValueEditor from "./ActionValueEditor";
import React, {useContext, useEffect, useMemo, useState} from "react";
import EnumsContext from "../../context/enums/EnumsContext";
import {MessageBox} from "./MessageBox";
import PropTypes from "prop-types";
import moment from 'moment';

ActionPropertiesTable.propTypes = {
    data: PropTypes.array,
    properties: PropTypes.array,
    onChange: PropTypes.func.isRequired,
    // the height comes from this parent, or is given
    parentContentRef: PropTypes.object,
    height: PropTypes.string,
    readOnly: PropTypes.bool
}

export default function ActionPropertiesTable(props) {

    const enumsContext = useContext(EnumsContext);
    const {enums, fetchEnums} = enumsContext;
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const data = useMemo(() => convertPropertiesDates(props.data, props.properties), [props.data, props.properties]);
    const properties = props.properties;
    const changeableFields = ['uuid', 'action', 'title', 'value'];
    const fieldsSpecification = {
        uuid: {title: 'Title', check: ['notEmpty']}
    };

    useEffect(() => {
        if (enums == null)
            fetchEnums();
    }, [enums]);

    const setData = (newData) => {
        props.onChange(newData);
    }

    const getInitialProperty = () => {
        if (properties.length > 0) {
            return properties[0].uuid;
        } else
            return 'none';
    }

    const getPropertiesLookup = (properties) => {
        if (properties.length > 0)
            return properties.reduce((obj, item) => ({...obj, [item['uuid']]: item.title}), {});
        else
            return {none: '- none -'};
    }

    const getEnumLookup = (property) => {
        if (property.type === 'select') {
            const enumDef = getEnumDef(property);
            return (enumDef?.items ?? []).reduce((obj, item) => ({...obj, [item['value']]: item.text}), {});
        } else
            return null;
    }

    const getEnumDef = (property) => {
        const propDef = getPropertyByUuid(properties, property.uuid);
        return (enums ?? []).filter(e => e.id === propDef.enumId)[0];
    }

    const renderValue = (property, value) => {
        if (property == null) {
            return value != null ? value.toString() : '';
        } else if (property.type === 'datetime') {
            return moment(value).format('DD.MM.yyyy, HH:mm:ss');
        } else if (property.type === 'date') {
            return moment(value).format('DD.MM.yyyy');
        } else if (property.type === 'time') {
            return moment(value).format('HH:mm:ss');
        } else
            return value != null ? value.toString() : '';
    }

    const validateValue = (newData) => {
        if (newData.action === 'setValue' && newData.value == null) {
            return `Incorrect value! `;
        } else
            return null;
    }

    // index: the position of the edited row, which isn't a duplicate of itself
    const validatePropertyDuplicates = (newData, index) => {
        if (data.some((item, position) => position !== index && item.uuid === newData.uuid)) {
            return `Property can not be duplicated! `;
        } else
            return null;
    }

    const getEditable = () => {
        let editable = {};

        if (properties.length > 0)
            editable = {
                ...editable,
                onRowAdd: newData =>
                    new Promise((resolve, reject) => {
                        let message = validateItem(newData, fieldsSpecification);
                        let message2 = validateValue(newData);
                        let message3 = validatePropertyDuplicates(newData);

                        if (message != null || message2 != null || message3) {
                            setMessageBox({
                                open: true,
                                severity: 'warning',
                                title: 'Item is not valid',
                                message: message || message2 || message3
                            });
                            reject();
                            return;
                        }

                        setData([...data, newData]);
                        resolve();
                    })
            };

        editable = {
            ...editable,
            onRowUpdate: (newData, oldData, index) =>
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
                    let message2 = validateValue(newData);
                    let message3 = validatePropertyDuplicates(newData, index);
                    if (message != null || message2 != null || message3) {
                        setMessageBox({
                            open: true,
                            severity: 'warning',
                            title: 'Item is not valid',
                            message: message || message2 || message3
                        });
                        reject();
                        return;
                    }

                    setData(replaceRow(data, index, newData));
                    resolve();
                })
        };

        editable = {
            ...editable,
            onRowDelete: (oldData, index) =>
                new Promise((resolve) => {
                    setData(removeRow(data, index));
                    resolve();
                })
        };

        return editable;
    }

    return (
        <div style={{height: props.height}}>
            <ListGrid
                title={'Modify properties:'}
                height={props.height ?? getListHeight(props.parentContentRef)}
                readOnly={props.readOnly}
                onMoveRow={(from, to) => setData(movedRow(data, from, to))}
                columns={[
                    {
                        title: 'Property',
                        field: 'uuid',
                        type: 'string',
                        initialEditValue: getInitialProperty(properties),
                        lookup: getPropertiesLookup(properties)
                    },
                    {
                        title: 'Action',
                        field: 'action',
                        lookup: {'remove': 'Remove', 'setValue': 'Set value', 'setNull': 'Set null'},
                        initialEditValue: 'setValue'
                    },
                    {
                        title: 'Value',
                        field: 'value',
                        type: 'string',
                        render: rowData => {
                            if (rowData.action === 'setValue')
                                return renderValue(getPropertyByUuid(properties, rowData.uuid), rowData.value)
                            else
                                return '';
                        },
                        editComponent: props => {
                            const property = getPropertyByUuid(properties, props.rowData.uuid);
                            return props.rowData.action === 'setValue' && property != null
                                ? <ActionValueEditor key={property.uuid} property={property} lookup={getEnumLookup(property)}
                                                     value={props.value} onChange={props.onChange}/>
                                : <div/>;
                        }
                    }
                ]}
                data={data}
                editable={getEditable()}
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
            }
        );
    }
    return newProperties;
}
