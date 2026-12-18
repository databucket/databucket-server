import React, {useMemo, useState} from 'react';
import {Box, MenuItem, Select, ToggleButton, ToggleButtonGroup, Tooltip} from '@mui/material';
import {WarningAmber} from '@mui/icons-material';
import {removeRow, replaceRow} from '../../utils/TableHelper';
import {uuidV4} from '../../utils/JsonHelper';
import ListGrid from './ListGrid';
import {mergeProperties} from './PropertiesTable';
import {ListTab, OwnProperties} from './ItemTabs';
import {MessageBox} from './MessageBox';

export const MAX_INDEXED_PROPERTIES = 5;
// the same as IndexedPropertyDto.PATH_PATTERN on the server
const PATH_PATTERN = /^\$(\.[\p{L}\p{N}_\- ]+)+$/u;

const NO_PROPERTIES = [];

const indexType = property => property != null && property.type === 'numeric' ? 'number' : 'text';

// the names of the property types, as in the Properties tab
const PROPERTY_TYPES = {
    string: 'String', numeric: 'Numeric', datetime: 'Datetime', date: 'Date', time: 'Time', boolean: 'Boolean',
    select: 'Enum'
};

// an operator of the rules in the info text
const Op = ({children}) => <Box component='code' sx={{fontFamily: 'monospace', fontWeight: 'bold', color: 'text.primary'}}>{children}</Box>;

const INFO = <>
    A database index for each property makes the rules on it fast in a big bucket: text
    for <Op>==</Op>, <Op>in</Op> and <Op>like</Op> with a fixed beginning (e.g. A%), number
    for <Op>==</Op>, <Op>&lt;</Op>, <Op>&gt;</Op> and <Op>between</Op>.
</>;

/**
 * The indexed properties of a bucket (a tab of MasterDetail). They are chosen from the properties of the class and those
 * defined here, which stay only as long as they are indexed (until the bucket is saved: draft.indexProperties).
 */
export default function IndexedProperties({item, editing, change, dataClass}) {

    const [shown, setShown] = useState('indexes');
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const indexes = item.indexedProperties ?? NO_PROPERTIES;

    const properties = useMemo(() => {
        const ofClass = dataClass?.configuration ?? NO_PROPERTIES;
        // an indexed path that is not a property of the class comes back as a defined property
        const defined = item.indexProperties ?? indexes.filter(index => !ofClass.some(property => property.path === index.path))
            .map(index => ({uuid: uuidV4(), title: index.path.substring(2), path: index.path,
                type: index.type === 'number' ? 'numeric' : 'string'}));
        return mergeProperties(defined, dataClass);
    }, [item.indexProperties, indexes, dataClass]);

    const propertyOf = path => properties.find(property => property.path === path);
    const titleOf = path => propertyOf(path)?.title ?? '';

    // the type of the index as its property says, the own one when the property isn't there
    const withType = ({path, type}) => ({path, type: propertyOf(path) != null ? indexType(propertyOf(path)) : type});

    // why the type of the index doesn't match its property, null when it does
    const typeMismatch = index => {
        const property = propertyOf(index.path);
        if (property == null || indexType(property) === index.type)
            return null;
        return `The property is ${PROPERTY_TYPES[property.type] || property.type}: the index should be ${indexType(property)}.`
            + ' Edit the row and save it to change the type.';
    };

    // the error of an index, null when valid
    const errorOf = (index, others) => {
        if (index.path == null || index.path === '')
            return 'Choose a property.';
        if (!PATH_PATTERN.test(index.path))
            return 'A property like $.a.b (letters, digits, _, - and spaces).';
        return others.some(other => other.path === index.path) ? 'The property is already indexed.' : null;
    };

    const checked = (index, others, apply) => {
        const message = errorOf(index, others);
        if (message != null) {
            setMessageBox({open: true, severity: 'warning', title: 'Index is not valid', message});
            return Promise.reject();
        }
        apply(withType(index));
        return Promise.resolve();
    };

    // with the properties: one defined here stays when its index is removed
    const setIndexes = indexedProperties => change({indexedProperties, indexProperties: properties});

    const columns = [
        {
            title: 'Property', field: 'title',
            editComponent: ({rowData, onRowDataChange}) => (
                <Select fullWidth variant='standard' disableUnderline SelectDisplayProps={{'aria-label': 'Property'}}
                        sx={{fontSize: 'inherit'}} value={rowData.path || ''}
                        onChange={event => {
                            const path = event.target.value;
                            onRowDataChange({...rowData, path, title: titleOf(path), type: indexType(propertyOf(path))});
                        }}>
                    {properties.filter(({path}) => path != null && PATH_PATTERN.test(path)
                        && (path === rowData.path || !indexes.some(index => index.path === path)))
                        .map(({path, title}) => <MenuItem key={path} value={path}>{title || path}</MenuItem>)}
                </Select>
            )
        },
        // set by the chosen property
        {title: 'Path', field: 'path', editable: 'never'},
        {
            title: 'Type', field: 'type', editable: 'never',
            render: row => {
                const mismatch = typeMismatch(row);
                return mismatch == null ? row.type : (
                    <Tooltip title={mismatch}>
                        <Box component='span' sx={{display: 'inline-flex', alignItems: 'center', gap: 0.5}}>
                            {row.type}<WarningAmber fontSize='small' color='warning'/>
                        </Box>
                    </Tooltip>
                );
            }
        }
    ];

    return (
        <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
            {editing &&
                <ToggleButtonGroup exclusive size="small" value={shown} onChange={(event, value) => value != null && setShown(value)}
                                   sx={{px: 3, pt: 1.5, flexShrink: 0}}>
                    <ToggleButton value="indexes">{`Indexes (${indexes.length} of ${MAX_INDEXED_PROPERTIES})`}</ToggleButton>
                    <ToggleButton value="properties">Properties to choose from</ToggleButton>
                </ToggleButtonGroup>}
            <Box sx={{flex: 1, minHeight: 0}}>
                {!editing || shown === 'indexes'
                    ? <ListTab hint={INFO}>
                        <ListGrid
                            title=""
                            height="100%"
                            readOnly={!editing}
                            searchable={false}
                            // the type of the index doesn't match its property
                            isWarning={row => typeMismatch(row) != null}
                            columns={columns}
                            data={indexes.map(index => ({...index, title: titleOf(index.path)}))}
                            editable={{
                                onRowAdd: indexes.length >= MAX_INDEXED_PROPERTIES ? undefined
                                    : row => checked(row, indexes, index => setIndexes([...indexes, index])),
                                onRowUpdate: (row, old, position) => checked(row, removeRow(indexes, position),
                                    index => setIndexes(replaceRow(indexes, position, index))),
                                onRowDelete: (old, position) => {
                                    setIndexes(removeRow(indexes, position));
                                    return Promise.resolve();
                                }
                            }}
                        />
                    </ListTab>
                    : <OwnProperties properties={properties} dataClass={dataClass} editing
                                     used={properties.filter(({path}) => indexes.some(index => index.path === path)).map(({uuid}) => uuid)}
                                     onChange={indexProperties => change({indexProperties})}/>}
            </Box>
            <MessageBox config={messageBox} onClose={() => setMessageBox({...messageBox, open: false})}/>
        </Box>
    );
}
