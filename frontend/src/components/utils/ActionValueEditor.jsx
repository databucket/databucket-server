import React, {useEffect, useState} from 'react';
import {Checkbox, InputBase, MenuItem, Select} from '@mui/material';
import moment from 'moment';
import {useActionColor} from './SettingsGrid';

const DATE_TYPES = ['date', 'datetime', 'time'];
const INPUT_TYPES = {date: 'date', datetime: 'datetime-local', time: 'time', numeric: 'number', string: 'text'};
// the formats of the native inputs
const INPUT_FORMATS = {date: 'YYYY-MM-DD', datetime: 'YYYY-MM-DDTHH:mm:ss', time: 'HH:mm:ss'};

// a year of 4 digits
const INPUT_MAX = {date: '9999-12-31', datetime: '9999-12-31T23:59:59'};

const isDate = value => value instanceof Date && !isNaN(value);

// the value when it fits the type of the property, otherwise the one to start with
const fittingValue = (type, value, lookup) => {
    if (DATE_TYPES.includes(type))
        return isDate(value) ? value : new Date();
    if (type === 'numeric')
        return Number.isFinite(value) ? value : null;
    if (type === 'boolean')
        return value === true || value === false ? value : false;
    if (type === 'select')
        return value != null && lookup[value] !== undefined ? value : Object.keys(lookup)[0] ?? null;
    return typeof value === 'string' ? value : '';
};

const toText = (type, value) => value == null ? ''
    : DATE_TYPES.includes(type) ? moment(value).format(INPUT_FORMATS[type]) : String(value);

const fromText = (type, text) => {
    if (type === 'string')
        return text;
    if (text === '')
        return null;
    if (type === 'numeric')
        return Number(text);
    const date = moment(text, INPUT_FORMATS[type]).toDate();
    return isDate(date) ? date : null;
};

// The value a task sets to a property, edited as the type of the property (its enum: lookup). Use it with the key of the
// property: another one starts with a value of its type.
export default function ActionValueEditor({property, lookup, value, onChange}) {

    const {type, title} = property;
    const color = useActionColor();
    const [initial] = useState(() => fittingValue(type, value, lookup));
    // what is typed: a date not complete yet is no value, and giving it back would clear the field
    const [text, setText] = useState(() => toText(type, initial));

    useEffect(() => {
        if (initial !== value)
            onChange(initial);
    }, []);

    if (type === 'boolean')
        return <Checkbox size="small" color={color} checked={value === true} inputProps={{'aria-label': title}}
                         onChange={event => onChange(event.target.checked)}/>;
    if (type === 'select')
        return (
            <Select variant="standard" disableUnderline fullWidth value={lookup[value] !== undefined ? String(value) : ''}
                    SelectDisplayProps={{'aria-label': title}} sx={{fontSize: 'inherit'}}
                    onChange={event => onChange(event.target.value)}>
                {Object.entries(lookup).map(([key, label]) => <MenuItem key={key} value={key} dense>{label}</MenuItem>)}
            </Select>
        );
    return (
        <InputBase fullWidth type={INPUT_TYPES[type] ?? 'text'} value={text} placeholder={type}
                   // with seconds; any number
                   inputProps={{'aria-label': title, step: type === 'numeric' ? 'any' : 1, max: INPUT_MAX[type]}}
                   onChange={event => {
                       setText(event.target.value);
                       onChange(fromText(type, event.target.value));
                   }}
                   sx={{fontSize: 'inherit'}}/>
    );
}
