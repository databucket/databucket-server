import React, {useRef, useState} from 'react';
import {Alert, Box, TextField, ToggleButton, ToggleButtonGroup, Typography} from '@mui/material';
import {Utils as QbUtils} from '@react-awesome-query-builder/mui';
import {logicToRules} from '../../utils/LogicToRules';
import {rulesToLogic, sameLogic} from '../../utils/RulesToLogic';
import {getInitialTree} from './QueryBuilderHelper';
import RulesBuilder, {useBuilderConfig} from './RulesBuilder';

const RULES_PLACEHOLDER = '[["modifiedAt", "<", "@now-1d"]]';

const BUILDER = 'builder';
const JSON_TEXT = 'json';

const NOT_IN_BUILDER = 'These rules can\'t be shown in the builder (e.g. an operator like similar or ~, a property'
    + ' missing in Properties, a value written differently than the builder writes it): edit them as JSON.';

// the conditions [left, operator, right], also those in groups ({"or": [...]}, {"!": ...})
export const countRules = rules => {
    const count = item => {
        if (Array.isArray(item))
            return item.length === 3 && typeof item[1] === 'string' && !Array.isArray(item[0])
                ? 1
                : item.reduce((sum, child) => sum + count(child), 0);
        if (item != null && typeof item === 'object')
            return Object.values(item).reduce((sum, child) => sum + count(child), 0);
        return 0;
    };
    return Array.isArray(rules) ? count(rules) : 0;
};

// one item of the list per line
const formatRules = rules => {
    if (typeof rules === 'string')
        return rules;
    return rules == null || rules.length === 0 ? ''
        : '[\n' + rules.map(item => '  ' + JSON.stringify(item)).join(',\n') + '\n]';
};

// the text as a list (null when empty), or an error message
const parseRules = text => {
    if (text.trim() === '')
        return {rules: null};
    let rules;
    try {
        rules = JSON.parse(text);
    } catch (e) {
        return {error: 'Not valid JSON: ' + e.message};
    }
    if (!Array.isArray(rules))
        return {error: 'The rules are a list, e.g. ' + RULES_PLACEHOLDER};
    return {rules: rules.length > 0 ? rules : null};
};

// the tree of the builder for the rules, or null when the builder can't show them as they are
const treeOf = (rules, config) => {
    const logic = rulesToLogic(asJson(rules));
    if (logic == null)
        return null;
    try {
        const tree = QbUtils.checkTree(getInitialTree(logic, null, config), config);
        return sameLogic(logic, QbUtils.jsonLogicFormat(tree, config).logic) ? tree : null;
    } catch (e) {
        return null;
    }
};

// the rules as they are saved: dates as ISO text
const asJson = rules => rules == null ? rules : JSON.parse(JSON.stringify(rules));

// what the job keeps: the properties that are not in the class as they are there (null when none)
export const ownProperties = (properties, dataClass) => {
    const ofClass = new Map((dataClass?.configuration ?? []).map(property => [property.path, JSON.stringify(property)]));
    const own = properties.filter(property => ofClass.get(property.path) !== JSON.stringify(property));
    return own.length > 0 ? own : null;
};

/**
 * Why the rules of the draft can't be saved, or null. The draft holds, besides the rules (a list, or the text of the JSON
 * while it isn't valid), rulesError and rulesTree: the builder as the user left it.
 */
export const rulesProblem = ({rulesError}) => rulesError ?? null;

/**
 * The extra rules of a job (a tab of MasterDetail): in the query builder (the properties of the bucket's class and the
 * job's own) or as JSON, saved as the list of rules either way. Rules the builder can't show are shown as JSON.
 */
export default function JobRules({item, editing, change, properties, tags, users, enums}) {

    const config = useBuilderConfig({properties, tags, users, enums});
    const start = useRef({rules: item.rules ?? null}).current;
    const [tree, setTree] = useState(() => item.rulesTree != null ? getInitialTree(null, item.rulesTree, config)
        : typeof item.rules === 'string' ? null : treeOf(item.rules, config));
    const [mode, setMode] = useState(tree != null ? BUILDER : JSON_TEXT);
    const [text, setText] = useState(() => formatRules(item.rules));
    // the builder can't show the rules
    const [note, setNote] = useState(tree == null && typeof item.rules !== 'string');

    const changeMode = newMode => {
        if (newMode == null)
            return;
        if (newMode === JSON_TEXT)
            setText(formatRules(item.rules));
        else {
            const newTree = typeof item.rules === 'string' ? null : treeOf(item.rules, config);
            setNote(newTree == null);
            if (newTree == null)
                return;
            start.rules = item.rules ?? null;
            setTree(newTree);
        }
        setMode(newMode);
    };

    const onTree = ({tree: rulesTree, logic, isStart}) => {
        // a date of the picker is a Date: as the ISO text, as in the JSON (else the builder can't read it back)
        const rules = isStart ? start.rules : asJson(logicToRules(logic));
        change(rules == null && !isStart
            ? {rulesTree, rulesError: 'A condition can\'t be saved as rules (e.g. starts with, not any in): change it or edit the rules as JSON.'}
            : {rulesTree, rulesError: null, rules: rules != null && rules.length > 0 ? rules : null});
    };

    const onText = newText => {
        setText(newText);
        const {rules, error} = parseRules(newText);
        change({rulesTree: null, rulesError: error ?? null, rules: error != null ? newText : rules});
    };

    if (!editing && countRules(item.rules) === 0)
        return <Typography variant="body2" color="text.secondary" sx={{p: 3}}>
            No extra rules: the job runs on all the rows of the filter of its task.
        </Typography>;

    return (
        <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
            <Box sx={{px: 3, pt: 1.5, display: 'flex', alignItems: 'center', gap: 2, flexShrink: 0}}>
                {editing &&
                    <ToggleButtonGroup exclusive size="small" value={mode} onChange={(event, newMode) => changeMode(newMode)}>
                        <ToggleButton value={BUILDER}>Builder</ToggleButton>
                        <ToggleButton value={JSON_TEXT}>JSON</ToggleButton>
                    </ToggleButtonGroup>}
                <Typography variant="body2" color="text.secondary">
                    {'The job runs on the rows of the filter of its task that also match these rules.'}
                    {editing && mode === BUILDER && ' Dates also relative: @now, @now-2h (s, m, h, d, w). No conditions: no extra rules.'}
                    {editing && mode === JSON_TEXT && ' A list of rules [left, operator, right], groups as {"or": [...]}; dates also'
                        + ' relative: @now-2h. Empty: no extra rules.'}
                </Typography>
            </Box>
            {editing && note && <Alert severity="info" sx={{mx: 3, mt: 1.5, flexShrink: 0}}>{NOT_IN_BUILDER}</Alert>}
            {mode === BUILDER
                ? <Box sx={{p: 1}}>
                    <RulesBuilder config={config} startTree={tree} summary={false} onChange={editing ? onTree : undefined}/>
                </Box>
                : <Box sx={{p: 3, pt: 2}}>
                    {editing
                        ? <TextField fullWidth multiline minRows={8} value={text} placeholder={RULES_PLACEHOLDER}
                                     inputProps={{'aria-label': 'Rules as JSON', spellCheck: false}}
                                     error={item.rulesError != null} helperText={item.rulesError}
                                     InputProps={{sx: {fontFamily: 'monospace', fontSize: 'body2.fontSize'}}}
                                     onChange={event => onText(event.target.value)}/>
                        : <Box component="pre" sx={{m: 0, fontFamily: 'monospace', fontSize: 'body2.fontSize', whiteSpace: 'pre-wrap'}}>
                            {formatRules(item.rules)}
                        </Box>}
                </Box>}
        </Box>
    );
}
