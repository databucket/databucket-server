import React, {useEffect, useRef, useState} from 'react';
import {Box, Button, Checkbox, ListItemIcon, ListItemText, MenuItem, Popover, Select, TextField} from '@mui/material';
import {DatePicker} from '@mui/x-date-pickers/DatePicker';
import {DateTimePicker} from '@mui/x-date-pickers/DateTimePicker';
import {LocalizationProvider} from '@mui/x-date-pickers/LocalizationProvider';
import {AdapterMoment} from '@mui/x-date-pickers/AdapterMoment';
import moment from 'moment';
import TableDynamicIcon from '../utils/TableDynamicIcon';
import {useCheckColor} from '../utils/SettingsGrid';
import {getUsername} from '../../utils/ConfigurationStorage';

// The column filters of BucketDataGrid: a filter row with the values {field: value}, saved with the table state. The free
// DataGrid filters one column at a time only, so this is its own.

// how long to wait after typing
const TYPING_DELAY = 700;

// a column of the view has a filter unless its definition turns it off
export const hasFilter = column => column.filtering !== false && column.type !== 'time';

export const isDateColumn = column => column.type === 'datetime' || column.type === 'date';

// a number with an operator, kept as text: "5" (=), "!=5", ">5", ">=5", "<5", "<=5"
export const NUMBER_OPERATORS = ['=', '!=', '>', '>=', '<', '<='];
const NUMBER_LABELS = {'=': '=', '!=': '≠', '>': '>', '>=': '≥', '<': '<', '<=': '≤'};
export const parseNumberFilter = value => {
    const match = String(value).trim().match(/^(!=|>=|<=|>|<|=)?\s*(.*)$/);
    return {operator: match[1] ?? '=', number: match[2]};
};
const numberFilter = (operator, number) => number === '' ? '' : (operator === '=' ? number : operator + number);

// A date range {from, to}, both included. Days (yyyy-MM-dd) of a date column: they are stored without a time zone.
// Days with the time (yyyy-MM-dd HH:mm) of a datetime column: in the time zone of the browser, as the table shows them.
// The rules compare dates in the format of an ISO text (LogicSql).
const DAY = 'YYYY-MM-DD';
const MINUTE = 'YYYY-MM-DD HH:mm';
const hasTime = column => column.type === 'datetime';

// a day alone (kept from before the filter had the time) is the whole day
const toMinute = (text, name) => {
    const minute = moment(text, MINUTE, true);
    if (minute.isValid())
        return minute;
    const day = moment(text, DAY, true);
    return name === 'from' ? day : day.endOf('day');
};
const startOfDay = day => `${day}T00:00:00.000Z`;
const nextDay = day => {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return startOfDay(date.toISOString().slice(0, 10));
};

const isEmpty = value => value == null || value === '' || (Array.isArray(value) && value.length === 0)
    || (typeof value === 'object' && !Array.isArray(value) && !value.from && !value.to);

// the conditions of the filters as JsonLogic
export const filterLogic = (tableColumns, values) => {
    const parts = [];
    tableColumns.filter(hasFilter).forEach(column => {
        const value = values[column.field];
        if (isEmpty(value))
            return;
        const left = {var: column.source};
        const property = column.source.startsWith('$');
        if (isDateColumn(column)) {
            const time = hasTime(column);
            if (value.from)
                parts.push({'>=': [left, time ? toMinute(value.from, 'from').toISOString() : startOfDay(value.from)]});
            // up to the end of the day or of the minute
            if (value.to)
                parts.push({'<': [left, time ? toMinute(value.to, 'to').startOf('minute').add(1, 'minute').toISOString()
                    : nextDay(value.to)]});
        } else if (column.type === 'numeric') {
            if (Array.isArray(value))
                parts.push({in: [left, property ? value : value.map(v => parseFloat(v))]});
            else {
                const {operator, number} = parseNumberFilter(value);
                if (number !== '' && !isNaN(parseFloat(number)))
                    parts.push({[operator === '=' ? '==' : operator]: [left, parseFloat(number)]});
            }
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

// the current onChange for a timer started earlier: another filter may have been set since
const useLatest = value => {
    const latest = useRef(value);
    latest.current = value;
    return latest;
};

const TextFilter = ({value, onChange}) => {
    const [text, setText] = useState(value ?? '');
    const apply = useLatest(onChange);
    useEffect(() => {
        if (text === (value ?? ''))
            return;
        const timer = setTimeout(() => apply.current(text), TYPING_DELAY);
        return () => clearTimeout(timer);
    }, [text]);
    return (
        <TextField variant="standard" size="small" fullWidth value={text} placeholder="Filter"
                   onChange={event => setText(event.target.value)}
                   inputProps={{style: {fontSize: 13, padding: '2px 0'}}}/>
    );
};

// a number with its operator; typing waits like the text filter, the operator applies at once
const NumberFilter = ({value, onChange}) => {
    const parsed = parseNumberFilter(value ?? '');
    const [operator, setOperator] = useState(parsed.operator);
    const [text, setText] = useState(parsed.number);
    const apply = useLatest(onChange);
    const timer = useRef(null);
    useEffect(() => {
        const next = numberFilter(operator, text);
        if (next === (value ?? ''))
            return;
        timer.current = setTimeout(() => apply.current(next), TYPING_DELAY);
        return () => clearTimeout(timer.current);
    }, [text]);
    const changeOperator = next => {
        setOperator(next);
        // a number just typed is applied now, with this operator
        clearTimeout(timer.current);
        if (text !== '')
            onChange(numberFilter(next, text));
    };
    return (
        <Box sx={{display: 'flex', gap: 0.5}}>
            <Select variant="standard" size="small" value={operator} onChange={event => changeOperator(event.target.value)}
                    sx={{fontSize: 13, minWidth: 34}} title="Operator">
                {NUMBER_OPERATORS.map(op => <MenuItem key={op} value={op} dense>{NUMBER_LABELS[op]}</MenuItem>)}
            </Select>
            {/* text, not a number field: arrow keys and the mouse wheel don't change the value */}
            <TextField variant="standard" size="small" fullWidth value={text} placeholder="Filter"
                       onChange={event => setText(event.target.value.replace(/[^0-9.,-]/g, '').replace(',', '.'))}
                       inputProps={{inputMode: 'decimal', style: {fontSize: 13, padding: '2px 0'}}}/>
        </Box>
    );
};

// the calendar in English as the whole application, with the first day of the week of the browser's language
// (Monday when the browser doesn't tell it)
const CALENDAR_LOCALE = 'en-calendar';
const firstDayOfWeek = () => {
    try {
        const locale = new Intl.Locale(navigator.language);
        return (locale.getWeekInfo?.() ?? locale.weekInfo).firstDay % 7;
    } catch {
        return 1;
    }
};
const appLocale = moment.locale();
moment.defineLocale(CALENDAR_LOCALE, {parentLocale: 'en', week: {dow: firstDayOfWeek(), doy: 4}});
// a defined locale becomes the one of all the dates
moment.locale(appLocale);

const isComplete = date => date != null && date.isValid() && date.year() >= 1900;

// from and to in a small window: days, or with the time for a datetime column; the data is loaded once, when it closes.
// The calendar is the one of MUI, in the colours of the theme (the browser's own can't be styled)
const DateRangeFilter = ({value, withTime, onChange}) => {
    const format = withTime ? MINUTE : DAY;
    const toDate = (text, name) => !text ? null : withTime ? toMinute(text, name) : moment(text, DAY, true);
    const toText = date => isComplete(date) ? date.clone().locale('en').format(format) : '';

    const [anchor, setAnchor] = useState(null);
    const [range, setRange] = useState({from: toDate(value?.from, 'from'), to: toDate(value?.to, 'to')});
    const color = useCheckColor();
    const shown = value?.from || value?.to ? `${value.from || '…'} – ${value.to || '…'}` : null;
    const fields = {from: useRef(null), to: useRef(null)};
    const [cleared, setCleared] = useState(0);
    const clear = () => {
        setRange({from: null, to: null});
        // new fields: also what was typed only partly goes away
        setCleared(count => count + 1);
    };
    // The picker doesn't give a date typed without the time: it is read from the parts of the field, as the whole day (or
    // hour). Without the day it counts as none.
    const typedText = name => {
        const sections = fields[name].current?.getSections?.() ?? [];
        const part = (type, missing) => (sections.find(section => section.type === type)?.value || missing)?.padStart(2, '0');
        const [year, month, day] = [part('year'), part('month'), part('day')];
        if (!year || !month || !day)
            return '';
        return toText(moment(`${year}-${month}-${day} ${part('hours', name === 'from' ? '00' : '23')}:`
            + part('minutes', name === 'from' ? '00' : '59'), MINUTE, true));
    };
    const chosenText = name => isComplete(range[name]) ? toText(range[name]) : withTime ? typedText(name) : '';
    const close = () => {
        setAnchor(null);
        const dates = {from: chosenText('from'), to: chosenText('to')};
        // what was typed only partly isn't left in the fields
        setRange({from: toDate(dates.from, 'from'), to: toDate(dates.to, 'to')});
        if (dates.from !== (value?.from ?? '') || dates.to !== (value?.to ?? ''))
            onChange(dates.from || dates.to ? dates : '');
    };
    const Picker = withTime ? DateTimePicker : DatePicker;
    const picker = (label, name) => (
        <Picker key={`${name}-${cleared}`} label={label} format={format} value={range[name]}
                onChange={date => setRange(dates => ({...dates, [name]: date}))}
                // a day chosen without the time: the whole day
                {...(withTime ? {
                    ampm: false,
                    referenceDate: name === 'from' ? moment().startOf('day') : moment().endOf('day')
                } : {})}
                slotProps={{
                    field: {unstableFieldRef: fields[name]},
                    // the label in the colour of the frame (see MuiOutlinedInput in Themes)
                    textField: {size: 'small', fullWidth: true, color: 'secondary', InputLabelProps: {shrink: true}},
                    // the chosen day, hour and minute in the colour of the checkboxes
                    layout: {
                        sx: {
                            [['.MuiPickersDay-root', '.MuiMultiSectionDigitalClockSection-item']
                                .flatMap(item => ['', ':hover', ':focus'].map(state => `& ${item}.Mui-selected${state}`)).join(', ')]: {
                                backgroundColor: `${color}.main`, color: `${color}.contrastText`
                            },
                            '& .MuiDialogActions-root .MuiButton-root': {color: `${color}.main`}
                        }
                    }
                }}/>
    );
    return (
        <>
            <Box onClick={event => setAnchor(event.currentTarget)} title={shown ?? 'Date range'}
                 sx={{fontSize: 13, cursor: 'pointer', borderBottom: 1, borderColor: 'divider', py: '2px',
                     whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
                {shown ?? <span style={{opacity: 0.5}}>Filter</span>}
            </Box>
            <Popover open={anchor != null} anchorEl={anchor} onClose={close}
                     anchorOrigin={{vertical: 'bottom', horizontal: 'left'}}>
                <LocalizationProvider dateAdapter={AdapterMoment} adapterLocale={CALENDAR_LOCALE}>
                    <Box sx={{p: 2, display: 'flex', flexDirection: 'column', gap: 2, width: withTime ? 250 : 220}}>
                        {picker('From', 'from')}
                        {picker('To', 'to')}
                        <Box sx={{display: 'flex', justifyContent: 'space-between'}}>
                            <Button size="small" color={color} onClick={clear}>Clear</Button>
                            <Button size="small" color={color} variant="contained" onClick={close}>Apply</Button>
                        </Box>
                    </Box>
                </LocalizationProvider>
            </Popover>
        </>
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

// tags, enums and users: any of the chosen values (the keys of the lookup, as text)
const LookupFilter = ({column, value, onChange}) => {
    const checkboxColor = useCheckColor();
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
                    <Checkbox size="small" color={checkboxColor} checked={chosen.includes(key)} sx={{p: 0, mr: 1}}/>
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
                        : isDateColumn(column)
                            ? <DateRangeFilter value={value} withTime={hasTime(column)} onChange={onChange}/>
                            : column.type === 'numeric'
                                ? <NumberFilter value={value} onChange={onChange}/>
                                : <TextFilter value={value} onChange={onChange}/>}
            </Box>}
    </Box>
);
