import React, {useMemo, useRef, useState} from 'react';
import {Box, useTheme} from '@mui/material';
import {Query, Utils as QbUtils} from '@react-awesome-query-builder/mui';
import {createConfig, getInitialTree, renderBuilder, renderResult} from './QueryBuilderHelper';

// The query builder in a tab of MasterDetail (the rules of a filter, of a job). All the lists have to be loaded.

/** The configuration of the builder, the same object as long as nothing in it changes. */
export const useBuilderConfig = ({properties, tags, users, enums}) => {
    const theme = useTheme();
    return useMemo(() => createConfig(properties, tags, users, enums, theme), [properties, tags, users, enums, theme]);
};

// only shown (no onChange): it looks as when it is edited, without the buttons that change it, and can't be used (inert)
const SHOWN = {'& .group--actions, & .rule--header, & .group--drag-handler, & .rule--drag-handler': {visibility: 'hidden'}};

/** The tree as plain data, to be kept in a draft. */
export const plainTree = tree => JSON.parse(JSON.stringify(tree));

export const logicOfTree = (tree, config) => QbUtils.jsonLogicFormat(tree, config).logic;

/**
 * startTree: shown at first; onChange({tree, logic, isStart}): isStart = the rules are as at first, however they are
 * written, none = the rules are only shown; summary: the rules in one line under the builder.
 */
export default function RulesBuilder({config, startTree, onChange, summary = true}) {
    const [tree, setTree] = useState(startTree);
    const startLogic = useRef(null);
    if (startLogic.current == null)
        startLogic.current = JSON.stringify(logicOfTree(startTree, config)) ?? '';

    const shown = onChange == null;
    return <Box sx={shown ? SHOWN : undefined} {...(shown && {inert: ''})}>
        <Query
            {...config}
            value={tree}
            onChange={newTree => {
                setTree(newTree);
                const logic = logicOfTree(newTree, config);
                onChange?.({tree: plainTree(newTree), logic, isStart: (JSON.stringify(logic) ?? '') === startLogic.current});
            }}
            renderBuilder={renderBuilder}
        />
        {summary && renderResult({tree, config})}
    </Box>;
}

/** The tree of the logic, or of the tree kept with it. */
export const treeOfLogic = (logic, tree, config) => QbUtils.checkTree(getInitialTree(logic, tree, config), config);
