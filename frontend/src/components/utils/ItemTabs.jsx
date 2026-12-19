import React, {useContext, useMemo} from 'react';
import {Box, Typography} from '@mui/material';
import EnumsContext from '../../context/enums/EnumsContext';
import DetailFields, {fieldErrors} from './DetailFields';
import PropertiesTable, {mergeProperties} from './PropertiesTable';
import useLoaded from './useLoaded';

// Tabs of MasterDetail that several pages have.

export const NAME_FIELD = {title: 'Name', field: 'name', required: true, max: 30};
/**
 * The name of a copy, not used by any of the names yet: "name-copy", "name-copy-2"... (separator " " for a name with
 * spaces), shortened to max.
 */
export const copyName = (name, names, max = 30, separator = '-') => {
    const taken = new Set(names);
    for (let n = 1; ; n++) {
        const suffix = `${separator}copy${n > 1 ? separator + n : ''}`;
        const copy = name.slice(0, max - suffix.length) + suffix;
        if (!taken.has(copy))
            return copy;
    }
};

export const DESCRIPTION_FIELD = {title: 'Description', field: 'description', max: 250, type: 'multiline'};

/** The fields of the item itself (see DetailFields). */
export const detailsTab = fields => ({
    key: 'details', label: 'Details',
    errors: draft => fieldErrors(fields, draft),
    render: props => <DetailFields fields={fields} {...props}/>
});

/** A list in a tab with a hint over it. */
export const ListTab = ({hint, children}) => (
    <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
        {hint && <Typography variant="body2" component="div" color="text.secondary" sx={{px: 3, py: 1.5, flexShrink: 0}}>{hint}</Typography>}
        <Box sx={{flex: 1, minHeight: 0}}>{children}</Box>
    </Box>
);

const NO_PROPERTIES = [];

/** The properties of the class and those defined in the item, as they are used together. */
export const useProperties = (properties, dataClass) =>
    useMemo(() => mergeProperties(properties ?? NO_PROPERTIES, dataClass), [properties, dataClass]);

/**
 * The properties that can be used in the item: of its class and its own. used: uuids of those that can't be removed;
 * onChange(all the properties).
 */
export function OwnProperties({properties, dataClass, used, editing, onChange}) {
    const {enums, fetchEnums} = useContext(EnumsContext);
    useLoaded(enums, fetchEnums);
    const merged = useProperties(properties, dataClass);
    return <ListTab>
        <PropertiesTable
            title=""
            height="100%"
            readOnly={!editing}
            data={merged}
            enums={enums ?? NO_PROPERTIES}
            used={used}
            ofClass={(dataClass?.configuration ?? NO_PROPERTIES).map(({path}) => path)}
            onChange={onChange}
        />
    </ListTab>;
}

/** The number of the properties shown by OwnProperties. */
export const propertiesCount = (properties, dataClass) => mergeProperties(properties ?? NO_PROPERTIES, dataClass).length;
