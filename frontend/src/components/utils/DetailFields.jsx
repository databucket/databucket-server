import React, {useEffect, useRef} from 'react';
import {Autocomplete, Box, Checkbox, FormHelperText, TextField, Tooltip, Typography} from '@mui/material';
import {BooleanCell, useCheckColor} from './SettingsGrid';

// The fields of the chosen item (MasterDetail): name and value, when edited a control in the place of the value.
//
// fields: [{title, field, type, required, min, max, help, editable, ...}]
//   type: text (default), multiline, number (min), boolean, select (options: [{value, text}], emptyValue: the value of no
//         choice); help: what it means (under the control, in a tooltip of the name when only shown);
//   render(item): the value as shown; edit({item, value, onChange, change, error}): a control of its own;
//   editable = false: only shown; existing: not for a new item.

const isEmptyChoice = ({emptyValue}, value) => value == null || value === '' || (emptyValue !== undefined && String(value) === String(emptyValue));

const optionOf = ({options}, value) => (options ?? []).find(option => String(option.value) === String(value));

const errorOf = (spec, item) => {
    const value = item[spec.field];
    if (spec.type === 'select')
        return spec.required && isEmptyChoice(spec, value) ? 'Required' : null;
    if (spec.type === 'number')
        return value != null && value !== '' && (!Number.isInteger(value) || value < (spec.min ?? -Infinity))
            ? `A whole number, at least ${spec.min}` : null;
    if (spec.type === 'boolean' || spec.edit != null)
        return null;
    const text = value ?? '';
    if (text.trim() === '')
        return spec.required ? 'Required' : null;
    if (spec.min != null && text.length < spec.min)
        return `At least ${spec.min} characters`;
    return spec.max != null && text.length > spec.max ? `Up to ${spec.max} characters` : null;
};

/** What is wrong with the fields: {field: text}. */
export const fieldErrors = (fields, item) => Object.fromEntries(fields.filter(({editable}) => editable !== false)
    .map(spec => [spec.field, errorOf(spec, item)]).filter(([, error]) => error != null));

/** [{id, name}] as the options of a select. */
export const toOptions = (items, textOf = item => item.name) => (items ?? []).map(item => ({value: item.id, text: textOf(item)}))
    .sort((a, b) => a.text.localeCompare(b.text));

/** Names and values in two columns: [{title, value, help, control: true = a control, not a text}]. */
export const FieldLines = ({lines}) => (
    <Box sx={{display: 'grid', gridTemplateColumns: {xs: '110px minmax(0, 1fr)', sm: '130px minmax(0, 640px)'}, columnGap: 2, rowGap: 1.5}}>
        {lines.map(({title, value, help, control}) =>
            <React.Fragment key={title}>
                <Typography variant="body2" color="text.secondary" sx={{pt: control ? '10px' : 0}}>
                    {help != null ? <Tooltip title={help} placement="bottom-start"><span>{title}</span></Tooltip> : title}
                </Typography>
                <Typography variant="body2" component="div" sx={{overflowWrap: 'anywhere', whiteSpace: control ? undefined : 'pre-wrap'}}>
                    {value}
                </Typography>
            </React.Fragment>)}
    </Box>
);

const when = (at, by) => `${new Date(at).toLocaleString()}${by ? `, ${by}` : ''}`;

const INPUT = {sx: {fontSize: 'inherit'}};

const FieldControl = ({spec, item, error, change, inputRef}) => {
    const color = useCheckColor();
    const {title, field, type, help} = spec;
    const value = item[field];
    const onChange = newValue => change({[field]: newValue});
    const helperText = error ?? help;

    if (spec.edit != null)
        return <>
            {spec.edit({item, value, onChange, change, error})}
            {helperText != null && <FormHelperText error={error != null} sx={{mx: 1.75}}>{helperText}</FormHelperText>}
        </>;
    if (type === 'boolean')
        return <Box sx={{display: 'flex', alignItems: 'center', minHeight: 40}}>
            <Checkbox size="small" color={color} checked={value === true} sx={{ml: '-9px'}} inputProps={{'aria-label': title}}
                      onChange={event => onChange(event.target.checked)}/>
            {help != null && <Typography variant="caption" color="text.secondary">{help}</Typography>}
        </Box>;
    if (type === 'select')
        return <Autocomplete
            size="small" fullWidth autoHighlight openOnFocus={false}
            options={spec.options ?? []}
            value={optionOf(spec, value) ?? null}
            getOptionLabel={option => option.text}
            isOptionEqualToValue={(option, chosen) => option.value === chosen.value}
            renderOption={(props, option) => <li {...props} key={option.value}>{option.text}</li>}
            disableClearable={spec.required === true && !isEmptyChoice(spec, value)}
            onChange={(event, option) => onChange(option != null ? option.value : spec.emptyValue ?? null)}
            renderInput={params => <TextField {...params} error={error != null} helperText={helperText} placeholder="None"
                                              InputProps={{...params.InputProps, ...INPUT}}
                                              inputProps={{...params.inputProps, 'aria-label': title}}/>}
        />;
    return <TextField
        fullWidth size="small" variant="outlined" value={value ?? ''} type={type === 'number' ? 'number' : undefined}
        multiline={type === 'multiline'} minRows={type === 'multiline' ? 2 : undefined} inputRef={inputRef}
        inputProps={{'aria-label': title}} InputProps={INPUT} placeholder={spec.placeholder}
        error={error != null} helperText={helperText}
        onChange={event => onChange(type !== 'number' ? event.target.value
            : event.target.value === '' ? null : Number(event.target.value))}/>;
};

const shownValue = (spec, item) => {
    if (spec.render != null)
        return spec.render(item) || '–';
    const value = item[spec.field];
    if (spec.type === 'boolean')
        return <BooleanCell value={value}/>;
    if (spec.type === 'select')
        return (isEmptyChoice(spec, value) ? null : optionOf(spec, value)?.text) ?? '–';
    return value != null && value !== '' ? value : spec.emptyText ?? '–';
};

/** The tab with the fields of the item, then who created and changed it, and when. */
export default function DetailFields({fields, item, editing, original, change, errors, save, cancel}) {
    const firstInput = useRef(null);

    useEffect(() => {
        if (editing)
            firstInput.current?.focus();
    }, [editing]);

    const firstText = fields.find(({type, edit, editable}) => edit == null && editable !== false
        && (type == null || type === 'text'))?.field;
    const isNew = editing && original == null;

    const lines = fields.filter(({existing}) => !(isNew && existing)).map(spec => {
        const control = editing && spec.editable !== false;
        return {
            title: spec.title, control, help: control ? null : spec.help,
            value: control
                ? <FieldControl spec={spec} item={item} error={errors[spec.field]} change={change}
                                inputRef={spec.field === firstText ? firstInput : undefined}/>
                : shownValue(spec, item)
        };
    });
    if (item.createdAt != null)
        lines.push({title: 'Created', value: when(item.createdAt, item.createdBy)});
    if (item.modifiedAt != null)
        lines.push({title: 'Modified', value: when(item.modifiedAt, item.modifiedBy)});

    return (
        <Box component="form" noValidate autoComplete="off" sx={{p: 3}}
             onSubmit={event => {
                 event.preventDefault();
                 if (editing)
                     save();
             }}
             // not of a dialog opened here: its events come here too
             onKeyDown={event => event.key === 'Escape' && editing && !event.defaultPrevented
                 && event.currentTarget.contains(event.target) && cancel()}>
            <FieldLines lines={lines}/>
            {/* Enter in a text field saves: the form needs a button for it */}
            {editing && <button type="submit" hidden/>}
        </Box>
    );
}
