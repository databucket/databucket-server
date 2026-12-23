import React, {useEffect, useRef, useState} from 'react';
import {Autocomplete, Box, Checkbox, FormHelperText, TextField, Tooltip, Typography} from '@mui/material';
import {BooleanCell, toLocalInput, useCheckColor} from './SettingsGrid';
import OpenItemLink from './OpenItemLink';

// The fields of the chosen item (MasterDetail), each in its control: the same one when only shown (read-only) and when
// edited, so that nothing moves with Edit. Only what can't be changed here is a text.
//
// fields: [{title, field, type, required, min, max, help, editable, ...}]
//   type: text (default), multiline, number (min), boolean, select (options: [{value, text}], emptyValue: the value of no
//         choice; toChoice(value), fromChoice(option value): for a value kept in another way; page: where the chosen one is
//         opened from the field when only shown, see OpenItemLink), datetime;
//   validate(text): what is wrong with it, or null; help: what it means (under the control, in a tooltip of the name of a text);
//   placeholder: an example, when edited; emptyText: what no value means, when only shown;
//   render(item): the value of a text; edit({item, value, onChange, change, error, readOnly}): a control of its own;
//   editable = false: only shown, 'onAdd': set only in a new item; existing: not for a new item.

const isEmptyChoice = ({emptyValue}, value) => value == null || value === '' || (emptyValue !== undefined && String(value) === String(emptyValue));

const optionOf = ({options}, value) => (options ?? []).find(option => String(option.value) === String(value));

const choiceOf = ({toChoice}, value) => toChoice != null ? toChoice(value) : value;

// 'onAdd': set only in a new item
const isEditable = ({editable}, isNew) => editable !== false && (editable !== 'onAdd' || isNew);

const errorOf = (spec, item) => {
    const value = item[spec.field];
    if (spec.type === 'select')
        return spec.required && isEmptyChoice(spec, choiceOf(spec, value)) ? 'Required' : null;
    if (spec.type === 'number')
        return value != null && value !== '' && (!Number.isInteger(value) || value < (spec.min ?? -Infinity))
            ? `A whole number, at least ${spec.min}` : null;
    if (spec.type === 'boolean' || spec.type === 'datetime' || spec.edit != null)
        return null;
    const text = value ?? '';
    if (text.trim() === '')
        return spec.required ? 'Required' : null;
    if (spec.min != null && text.length < spec.min)
        return `At least ${spec.min} characters`;
    if (spec.max != null && text.length > spec.max)
        return `Up to ${spec.max} characters`;
    return spec.validate?.(text) ?? null;
};

/** What is wrong with the fields: {field: text}. */
export const fieldErrors = (fields, item) => Object.fromEntries(fields.filter(spec => isEditable(spec, item.id == null))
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

const INPUT = {fontSize: 'inherit'};

// a read-only control doesn't answer to the mouse and the focus as one that can be changed
const READ_ONLY_INPUT = {
    ...INPUT,
    '&&& .MuiOutlinedInput-notchedOutline': {borderColor: 'divider', borderWidth: 1}
};

/** sx of the input of a control of DetailFields, also of its own one (edit). */
export const inputSx = readOnly => readOnly ? READ_ONLY_INPUT : INPUT;

// the typed text is kept: a year being typed is a date already. Empty = null.
const DateTimeInput = ({title, value, onChange, ...props}) => {
    const [text, setText] = useState(toLocalInput(value));
    return <TextField fullWidth size="small" type="datetime-local" value={text}
                      // a year of 4 digits
                      inputProps={{'aria-label': title, max: '9999-12-31T23:59'}} {...props}
                      // the icon of the browser's calendar, in the dark theme too
                      InputProps={{sx: {...inputSx(false), colorScheme: theme => theme.palette.mode}}}
                      onChange={event => {
                          setText(event.target.value);
                          onChange(event.target.value === '' ? null : new Date(event.target.value).toISOString());
                      }}/>;
};

const FieldControl = ({spec, item, error, change, inputRef, readOnly}) => {
    const color = useCheckColor();
    const {title, field, type, help} = spec;
    const value = item[field];
    const onChange = newValue => change({[field]: newValue});
    const helperText = error ?? help;

    if (spec.edit != null)
        return <>
            {spec.edit({item, value, onChange, change, error, readOnly})}
            {helperText != null && <FormHelperText error={error != null} sx={{mx: 1.75}}>{helperText}</FormHelperText>}
        </>;
    if (type === 'boolean')
        return <Box sx={{display: 'flex', alignItems: 'center', minHeight: 40}}>
            {/* a checkbox has no read-only state, a disabled one would be hard to see */}
            <Checkbox size="small" color={color} checked={value === true} tabIndex={readOnly ? -1 : undefined}
                      sx={{ml: '-9px', pointerEvents: readOnly ? 'none' : undefined}}
                      inputProps={{'aria-label': title, 'aria-readonly': readOnly}}
                      onChange={event => !readOnly && onChange(event.target.checked)}/>
            {help != null && <Typography variant="caption" color="text.secondary">{help}</Typography>}
        </Box>;
    if (type === 'datetime' && !readOnly)
        return <DateTimeInput title={title} value={value} onChange={onChange} helperText={helperText}/>;
    if (type === 'select') {
        const chosen = optionOf(spec, choiceOf(spec, value)) ?? null;
        return <Autocomplete
            size="small" fullWidth autoHighlight openOnFocus={false} readOnly={readOnly} forcePopupIcon={!readOnly}
            options={spec.options ?? []}
            value={chosen}
            getOptionLabel={option => option.text}
            isOptionEqualToValue={(option, chosen) => option.value === chosen.value}
            renderOption={(props, option) => <li {...props} key={option.value}>{option.text}</li>}
            disableClearable={spec.required === true && !isEmptyChoice(spec, choiceOf(spec, value))}
            onChange={(event, option) => {
                const choice = option != null ? option.value : spec.emptyValue ?? null;
                onChange(spec.fromChoice != null ? spec.fromChoice(choice) : choice);
            }}
            renderInput={params => <TextField {...params} error={error != null} helperText={helperText} placeholder="None"
                                              InputProps={{
                                                  ...params.InputProps, sx: inputSx(readOnly),
                                                  ...(readOnly && spec.page != null && chosen != null && {
                                                      endAdornment: <OpenItemLink page={spec.page} id={chosen.value} name={chosen.text}/>
                                                  })
                                              }}
                                              inputProps={{...params.inputProps, 'aria-label': title}}/>}
        />;
    }
    return <TextField
        fullWidth size="small" variant="outlined" type={type === 'number' ? 'number' : undefined}
        value={type === 'datetime' && value ? new Date(value).toLocaleString() : value ?? ''}
        multiline={type === 'multiline'} minRows={type === 'multiline' ? 2 : undefined} inputRef={inputRef}
        inputProps={{'aria-label': title}} InputProps={{sx: inputSx(readOnly), readOnly}}
        // an example would look like a value
        placeholder={readOnly ? spec.emptyText ?? '–' : spec.placeholder}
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
    return value != null && value !== '' ? value : '–';
};

/** The tab with the fields of the item, then who created and changed it, and when. */
export default function DetailFields({fields, item, editing, original, change, errors, save, cancel}) {
    const firstInput = useRef(null);

    useEffect(() => {
        if (editing)
            firstInput.current?.focus();
    }, [editing]);

    const isNew = editing && original == null;
    const firstText = fields.find(spec => spec.edit == null && isEditable(spec, isNew)
        && (spec.type == null || spec.type === 'text'))?.field;

    const lines = fields.filter(({existing}) => !(isNew && existing)).map(spec => {
        const control = isEditable(spec, isNew);
        return {
            title: spec.title, control, help: control ? null : spec.help,
            value: control
                ? <FieldControl spec={spec} item={item} error={errors[spec.field]} change={change} readOnly={!editing}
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
