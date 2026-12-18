import {getListHeight, movedRow, removeRow, replaceRow} from "../../utils/TableHelper";
import {
    isItemChanged,
    validateItem
} from "../../utils/JsonHelper";
import ListGrid from "./ListGrid";
import React, {useEffect, useState} from "react";
import {MessageBox} from "./MessageBox";
import SelectSingleFieldLookup, {
    commonFields
} from "../lookup/SelectSingleFieldLookup";

export default function ColumnsTable(props) {

    const [messageBox, setMessageBox] = useState(
        {open: false, severity: 'error', title: '', message: ''});
    const columns = props.columns;
    const properties = props.properties;
    const changeableFields = ['uuid', 'enabled', 'hidden', 'editable',
        'sorting', 'filtering', 'width', 'fullValue']; // disabled: format, align, width
    const fieldsSpecification = {
        uuid: {title: 'Title', check: ['notEmpty']}
    };

    // This timeout allows to set dialog size before first rendering
    const [delay, setDelay] = useState(props.height == null);
    useEffect(() => {
        setTimeout(() => setDelay(false), 1)
    }, []);

    const setData = (newData) => {
        props.onChange(newData);
    }

    const titles = Object.fromEntries(properties.concat(commonFields).map(property => [property.uuid, property.title]));

    return !delay && (
        <div style={{height: props.height}}>
            <ListGrid
                title={props.title ?? 'Class origin or defined properties:'}
                height={props.height ?? getListHeight(props.parentContentRef)}
                readOnly={props.readOnly}
                onMoveRow={(from, to) => setData(movedRow(columns, from, to))}
                columns={[
                    {
                        title: 'Enabled',
                        field: 'enabled',
                        type: 'boolean',
                        initialEditValue: true
                    },
                    {
                        title: 'Title',
                        field: 'uuid',
                        type: 'string',
                        minWidth: 180,
                        initialEditValue: "uuid_data_id",
                        lookup: titles,
                        editComponent: props => <SelectSingleFieldLookup
                            selected={props.rowData.uuid}
                            properties={properties}
                            onChange={props.onChange}/>
                    },
                    {
                        title: 'Hidden',
                        field: 'hidden',
                        type: 'boolean',
                        initialEditValue: false
                    },
                    {
                        title: 'Width',
                        field: 'width',
                        minWidth: 80,
                        type: 'string',
                        editable: 'always',
                        emptyValue: ''
                    },
                    {
                        title: 'Full value',
                        tooltip: 'The column is always wide enough for its whole values, e.g. a UID: it can\'t be narrowed and Width doesn\'t make it narrower',
                        field: 'fullValue',
                        type: 'boolean',
                        initialEditValue: false
                    },
                    {
                        title: 'Editable',
                        field: 'editable',
                        lookup: {
                            'always': 'Always',
                            'never': 'Never',
                            'onAdd': 'On add',
                            'onUpdate': 'On update'
                        },
                        initialEditValue: 'always'
                    },
                    {
                        title: 'Sorting',
                        field: 'sorting',
                        type: 'boolean',
                        initialEditValue: true
                    },
                    {
                        title: 'Filtering',
                        field: 'filtering',
                        type: 'boolean',
                        initialEditValue: true
                    }
                ]}
                data={columns}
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

                            setData([...columns, newData]);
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

                            setData(replaceRow(columns, index, newData));
                            resolve();
                        }),
                    onRowDelete: (oldData, index) =>
                        new Promise((resolve) => {
                            setData(removeRow(columns, index));
                            resolve();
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
