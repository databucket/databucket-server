import React, {useEffect, useState} from 'react';
import {Box, Checkbox, ListItemIcon, ListItemText, MenuItem, Select, TextField} from '@mui/material';
import TableDynamicIcon from '../utils/TableDynamicIcon';
import {getUsername} from '../../utils/ConfigurationStorage';

// PROTOTYPE: the column filters of the data grid (BucketDataGrid), as the filter row of the classic table: the same
// values ({field: value}, saved with the table state, so both tables share them) and the same rules
// (BucketDataTable.consolidateAllConditions). The free DataGrid filters one column at a time only, so this is its own.

// the classic table waits as long after typing
const TYPING_DELAY = 700;

// a column of the view (prepared for the classic table) has a filter unless its definition turns it off; dates have
// none (their filter of the classic table adds no condition)
export const hasFilter = column => column.filtering !== false && column.type !== 'datetime' && column.type !== 'date';

const isEmpty = value => value == null || value === '' || (Array.isArray(value) && value.length === 0);

// the conditions of the filters as JsonLogic, the rules of the classic table
export const filterLogic = (tableColumns, values) => {
    const parts = [];
    tableColumns.filter(hasFilter).forEach(column => {
        const value = values[column.field];
        if (isEmpty(value))
            return;
        const left = {var: column.source};
        const property = column.source.startsWith('$');
        if (column.type === 'numeric') {
            if (Array.isArray(value))
                parts.push({in: [left, property ? value : value.map(v => parseFloat(v))]});
            else
                parts.push({'==': [left, parseFloat(value)]});
        } else if (column.type === 'boolean') {
            parts.push({'==': [left, value === 'checked']});
        } else if (Array.isArray(value)) {
            parts.push({in: [left, value]});
        } else if (!property && value === '@currentUser') {
            parts.push({like: [left, getUsername()]});
        } else {
            parts.push({like: [left, `%${value}%`]});
        }
    });
    return parts;
};

// keeps the events of the filter from the header (sorting on a click, keyboard navigation)
const stop = event => event.stopPropagation();

const TextFilter = ({value, numeric, onChange}) => {
    const [text, setText] = useState(value ?? '');
    useEffect(() => {
        if (text === (value ?? ''))
            return;
        const timer = setTimeout(() => onChange(text), TYPING_DELAY);
        return () => clearTimeout(timer);
    }, [text]);
    return (
        <TextField variant="standard" size="small" fullWidth value={text} placeholder="Filter"
                   type={numeric ? 'number' : 'text'}
                   onChange={event => setText(event.target.value)}
                   inputProps={{style: {fontSize: 13, padding: '2px 0'}}}/>
    );
};

const BooleanFilter = ({value, onChange}) => (
    <Select variant="standard" size="small" fullWidth value={value ?? ''} displayEmpty
            onChange={event => onChange(event.target.value)} sx={{fontSize: 13}}>
        <MenuItem value=""><em>Any</em></MenuItem>
        <MenuItem value="checked">Yes</MenuItem>
        <MenuItem value="unchecked">No</MenuItem>
    </Select>
);

// tags, enums and users: any of the chosen values (the keys of the lookup, as text, as the classic table keeps them)
const LookupFilter = ({column, value, onChange}) => {
    const chosen = Array.isArray(value) ? value : [];
    const items = column.enumItems;
    const label = key => column.lookup[key] ?? key;
    return (
        <Select variant="standard" size="small" fullWidth multiple value={chosen} displayEmpty
                onChange={event => onChange(event.target.value)} sx={{fontSize: 13}}
                renderValue={selected => selected.length === 0
                    ? <span style={{opacity: 0.5}}>Filter</span>
                    : selected.map(label).join(', ')}>
            {Object.keys(column.lookup).map(key =>
                <MenuItem key={key} value={key} dense>
                    <Checkbox size="small" checked={chosen.includes(key)} sx={{p: 0, mr: 1}}/>
                    {items != null &&
                        <ListItemIcon><TableDynamicIcon icon={items.find(item => item.value === key)?.icon}/></ListItemIcon>}
                    <ListItemText primary={label(key)}/>
                </MenuItem>)}
        </Select>
    );
};

// the header of a column with its filter under the title
export const FilterHeader = ({column, title, value, onChange}) => (
    <Box sx={{display: 'flex', flexDirection: 'column', width: '100%', minWidth: 0}}>
        <span className="MuiDataGrid-columnHeaderTitle" style={{fontWeight: 500}}>{title}</span>
        {hasFilter(column) &&
            <Box onClick={stop} onMouseDown={stop} onKeyDown={stop} onDoubleClick={stop}>
                {column.lookup != null
                    ? <LookupFilter column={column} value={value} onChange={onChange}/>
                    : column.type === 'boolean'
                        ? <BooleanFilter value={value} onChange={onChange}/>
                        : <TextFilter value={value} numeric={column.type === 'numeric'} onChange={onChange}/>}
            </Box>}
    </Box>
);
