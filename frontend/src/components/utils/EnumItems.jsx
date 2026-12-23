import React, {useState} from 'react';
import {Menu, MenuItem} from '@mui/material';
import {UnfoldMore} from '@mui/icons-material';
import {movedRow, removeRow, replaceRow, sortedRows} from '../../utils/TableHelper';
import SelectIconDialog from '../dialogs/SelectIconDialog';
import ListGrid from './ListGrid';
import {MessageBox} from './MessageBox';
import StyledIcon from './StyledIcon';

const NO_ICON = {name: "help", color: null, svg: null};

const VALUE_COLUMNS = [{title: 'Value', field: 'value'}, {title: 'Text', field: 'text'}];
const ICON_COLUMN = {
    title: 'Icon', field: 'icon', searchable: false, width: 100, initialEditValue: NO_ICON,
    // an item added before the icons were turned on has none yet
    render: ({icon}) => icon != null && <StyledIcon iconName={icon.name} iconColor={icon.color} iconSvg={icon.svg}/>,
    editComponent: ({value, onChange}) => <SelectIconDialog icon={value ?? NO_ICON} onChange={onChange} inRow/>
};

/** Why the items of an enum can't be saved, or null. */
export const enumProblem = ({items, iconsEnabled}) => {
    if (items.length === 0)
        return 'An enum needs at least one item.';
    if (new Set(items.map(({value}) => value)).size !== items.length)
        return 'The values of the items must be unique.';
    return iconsEnabled === true && items.some(({icon}) => icon == null) ? 'Every item must have an icon.' : null;
};

const itemError = ({value, text}) => !value ? 'The value must not be empty' : !text ? 'The text must not be empty' : null;

const itemOf = ({value, text, icon}) => ({value, text, icon});

/** The items of an enum (Settings > Enums), in the order of the user. */
export default function EnumItems({items, iconsEnabled, readOnly, onChange}) {

    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    // the Sort menu: sorts the items for good (the order of the list in the data)
    const [sortMenuAnchor, setSortMenuAnchor] = useState(null);

    const sortItems = (field, descending) => {
        onChange(sortedRows(items, field, descending));
        setSortMenuAnchor(null);
    };

    // a wrong item stays edited
    const checked = (item, apply) => {
        const message = itemError(item);
        if (message != null) {
            setMessageBox({open: true, severity: 'error', title: 'Error', message});
            return Promise.reject();
        }
        apply(itemOf(item));
        return Promise.resolve();
    };

    return (
        <>
            <ListGrid
                title=""
                height="100%"
                readOnly={readOnly}
                columns={iconsEnabled ? [...VALUE_COLUMNS, ICON_COLUMN] : VALUE_COLUMNS}
                data={items}
                onMoveRow={(from, to) => onChange(movedRow(items, from, to))}
                editable={{
                    onRowAdd: item => checked(item, added => onChange([...items, added])),
                    onRowUpdate: (item, old, index) => checked(item, edited => onChange(replaceRow(items, index, edited))),
                    onRowDelete: (old, index) => {
                        onChange(removeRow(items, index));
                        return Promise.resolve();
                    }
                }}
                toolbarActions={readOnly ? undefined : [{
                    title: 'Sort items', icon: UnfoldMore, disabled: items.length < 2,
                    onClick: event => setSortMenuAnchor(event.currentTarget)
                }]}
            />
            <Menu anchorEl={sortMenuAnchor} open={sortMenuAnchor != null} onClose={() => setSortMenuAnchor(null)}>
                <MenuItem onClick={() => sortItems('value', false)}>Value: A → Z</MenuItem>
                <MenuItem onClick={() => sortItems('value', true)}>Value: Z → A</MenuItem>
                <MenuItem onClick={() => sortItems('text', false)}>Text: A → Z</MenuItem>
                <MenuItem onClick={() => sortItems('text', true)}>Text: Z → A</MenuItem>
            </Menu>
            <MessageBox config={messageBox} onClose={() => setMessageBox({...messageBox, open: false})}/>
        </>
    );
}
