import React from "react";
import {
    Box,
    Checkbox,
    FormControl,
    FormControlLabel,
    FormGroup,
    MenuItem,
    Radio,
    RadioGroup,
    Select,
    styled,
    TextField
} from '@mui/material';
import PropTypes from "prop-types";
import ActionPropertiesTable from "./ActionPropertiesTable";
import {useCheckColor} from "./SettingsGrid";
import {getUsername} from "../../utils/ConfigurationStorage";

// the given fields of an object that are set
const pick = (object, keys) => Object.fromEntries(keys.filter(key => object?.[key] != null).map(key => [key, object[key]]));

const PREFIX = 'TaskActions';

const classes = {
    settingsContainer: `${PREFIX}-settingsContainer`,
    propertiesContainer: `${PREFIX}-propertiesContainer`
};

const Root = styled('div')(() => ({
    [`& .${classes.settingsContainer}`]: {
        height: '27%',
        marginLeft: '20px',
        marginTop: '10px'
    },

    [`& .${classes.propertiesContainer}`]: {
        height: '72%'
    }
}));

TaskActions.propTypes = {
    actions: PropTypes.object,
    properties: PropTypes.array,
    tags: PropTypes.array,
    onChange: PropTypes.func.isRequired,
    // remove, modify and clear history (false: only reserve, when the view has reservation but no tasks)
    taskTypes: PropTypes.bool,
    // reserve data: in the task execution of a view with reservation (not in saved tasks)
    reserveType: PropTypes.bool,
    // clear history: false in the task execution of a bucket that keeps no history
    historyType: PropTypes.bool,
    // the users an admin can reserve for (target owner); null: only for the current user
    owners: PropTypes.array,
    // in a tab of the settings: the list takes the rest of the height
    fill: PropTypes.bool,
    // a saved task: reserves by default for the user who runs it (username null), owners can be chosen also as that
    savedTask: PropTypes.bool,
    // shown as when edited, but nothing can be changed
    readOnly: PropTypes.bool
}

// the target owner "the user who runs the task" in the select (a saved task)
const RUNNER = '';

// the most data rows reserved at once
export const MAX_RESERVATION = 1000;

// the settings of reserving data: free rows matching the rules, for the current user or, by an admin, another one
// number: by default 1, or e.g. the number of the rows selected in the table
export const reserveActions = (username, number = 1) => ({type: 'reserve', number, random: false, username, properties: []});

export const isReserveValid = (actions) => Number.isInteger(actions.number) && actions.number >= 1
    && actions.number <= MAX_RESERVATION;

export default function TaskActions(props) {
    const color = useCheckColor();


    const actionsPropertiesContentRef = React.useRef(null);
    const taskTypes = props.taskTypes !== false;

    const handleActionTypeChange = (event) => {
        if (event.target.value === 'reserve')
            props.onChange({...reserveActions(props.savedTask ? null : getUsername(), props.reserveNumber),
                ...pick(props.actions, ['number', 'random', 'username'])});
        else
            props.onChange({...props.actions, type: event.target.value});
    }

    const handleActionSetTag = (event) => {
        props.onChange({...props.actions, setTag: event.target.checked, tagId: props.tags[0].id});
    }

    const handleActionSetReserved = (event) => {
        if (event.target.checked === true && props.actions.reserved == null)
            props.onChange({...props.actions, setReserved: event.target.checked, reserved: true});
        else
            props.onChange({...props.actions, setReserved: event.target.checked});
    }

    const handleActionReserveChange = (event) => {
        props.onChange({...props.actions, reserved: (event.target.value === 'true')});
    }

    const handleTagChange = (event) => {
        props.onChange({...props.actions, tagId: event.target.value});
    }

    const onActionPropertiesChange = (updatedProperties) => {
        props.onChange({...props.actions, properties: updatedProperties});
    }

    // read-only: the same controls, inert (neither clicked nor focused)
    return (
        <Box sx={{height: props.fill ? '100%' : '95%'}} {...(props.readOnly && {inert: ''})}>
        <Root style={props.fill ? {height: '100%', display: 'flex', flexDirection: 'column'} : {height: '100%'}}>
            <div className={classes.settingsContainer} style={props.fill ? {height: 'auto', flexShrink: 0, margin: '12px 24px'} : undefined}>
                {/* read-only: the radios and checkboxes greyed out through the FormControl, the fields below */}
                <FormControl component="fieldset" disabled={props.readOnly === true}>
                    <RadioGroup
                        row
                        value={props.actions.type || ''}
                        onChange={handleActionTypeChange}
                    >
                        {taskTypes && <FormControlLabel
                            value="remove"
                            control={<Radio color={color} />}
                            label="Remove data"
                        />}
                        {taskTypes && <FormControlLabel
                            value="modify"
                            control={<Radio color={color} />}
                            label="Modify data"
                        />}
                        {/* a saved task that clears the history still shows what it does */}
                        {taskTypes && (props.historyType !== false || props.actions.type === 'clear history') && <FormControlLabel
                            value="clear history"
                            control={<Radio color={color} />}
                            label="Clear history"
                        />}
                        {props.reserveType && <FormControlLabel
                            value="reserve"
                            control={<Radio color={color} />}
                            label="Reserve data"
                        />}
                    </RadioGroup>
                    {props.actions.type === 'reserve' &&
                    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, marginTop: 8}}>
                        <TextField
                            label="Number of data rows"
                            type="number"
                            variant="standard"
                            color="secondary"
                            disabled={props.readOnly === true}
                            value={Number.isNaN(props.actions.number) ? '' : props.actions.number}
                            onChange={e => props.onChange({...props.actions, number: parseInt(e.target.value, 10)})}
                            inputProps={{min: 1, max: MAX_RESERVATION, step: 1}}
                            error={!isReserveValid(props.actions)}
                            helperText={isReserveValid(props.actions) ? ' ' : `From 1 to ${MAX_RESERVATION}`}
                            sx={{width: 220}}
                        />
                        {props.owners != null &&
                        <TextField
                            select
                            label="Target owner"
                            variant="standard"
                            color="secondary"
                            disabled={props.readOnly === true}
                            value={props.actions.username ?? RUNNER}
                            onChange={e => props.onChange({...props.actions, username: e.target.value === RUNNER ? null : e.target.value})}
                            helperText={props.savedTask ? 'Only an admin who runs the task reserves for someone else.' : undefined}
                            // the runner is the empty value, shown as a choice
                            InputLabelProps={props.savedTask ? {shrink: true} : undefined}
                            SelectProps={props.savedTask ? {displayEmpty: true} : undefined}
                            sx={{width: props.savedTask ? 320 : 220}}
                        >
                            {props.savedTask && <MenuItem value={RUNNER}><em>The user who runs the task</em></MenuItem>}
                            {props.owners.map(user =>
                                <MenuItem key={user.id} value={user.username}>{user.username}</MenuItem>)}
                        </TextField>
                        }
                        <FormControlLabel
                            label="Random data rows"
                            control={<Checkbox checked={props.actions.random || false} color={color}
                                               onChange={e => props.onChange({...props.actions, random: e.target.checked})}/>}
                        />
                    </div>
                    }
                    {props.actions.type === 'modify' &&
                    <div>
                        {props.tags != null && props.tags.length > 0 &&
                        <FormGroup row>
                            <FormControlLabel
                                label="Set tag"
                                control={<Checkbox checked={props.actions.setTag || false} onChange={handleActionSetTag} color={color}/>}
                            />
                            {props.actions.setTag === true &&
                            <FormControlLabel
                                label=''
                                labelPlacement="start"
                                control={
                                    <Select
                                        id="tag-select"
                                        onChange={handleTagChange}
                                        value={props.actions.tagId}
                                        color="secondary"
                                        variant="standard"
                                        disabled={props.readOnly === true}
                                    >
                                        {props.tags.map(tag => (
                                            <MenuItem key={tag.id} value={tag.id}>
                                                {tag.name}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                }
                            />
                            }
                        </FormGroup>
                        }
                        <FormGroup row>
                            <FormControlLabel
                                label="Set reserved"
                                control={<Checkbox checked={props.actions.setReserved || false} onChange={handleActionSetReserved} color={color}/>}
                            />
                            {props.actions.setReserved === true &&
                            <RadioGroup row value={props.actions.reserved || false} onChange={handleActionReserveChange}>
                                <FormControlLabel
                                    value={true}
                                    control={<Radio color={color}/>}
                                    label="True"
                                />
                                <FormControlLabel
                                    value={false}
                                    control={<Radio color={color}/>}
                                    label="False"
                                />
                            </RadioGroup>
                            }
                        </FormGroup>
                    </div>
                    }
                </FormControl>
            </div>
            {props.actions.type === 'modify' &&
            <div ref={actionsPropertiesContentRef} className={classes.propertiesContainer}
                 style={props.fill ? {height: 'auto', flex: 1, minHeight: 200} : undefined}>
                <ActionPropertiesTable
                    data={props.actions.properties ?? []}
                    properties={props.properties}
                    onChange={onActionPropertiesChange}
                    readOnly={props.readOnly}
                    height={props.fill ? '100%' : undefined}
                    parentContentRef={actionsPropertiesContentRef}
                />
            </div>
            }
        </Root>
        </Box>
    );
}
