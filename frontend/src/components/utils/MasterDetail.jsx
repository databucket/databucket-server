import {AREA_PAGE_HEIGHT} from '../common/CustomAppBar';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useParams} from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    IconButton,
    Tab,
    Tabs,
    Tooltip,
    Typography,
    useTheme
} from '@mui/material';
import AddBox from '@mui/icons-material/AddBox';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import Edit from '@mui/icons-material/Edit';
import Refresh from '@mui/icons-material/Refresh';
import {getTableState, setTableState} from '../../utils/ConfigurationStorage';
import {getTableToolbarBackgroundColor, TABLE_TOOLBAR_HEIGHT, TOOLBAR_ICONS} from '../../utils/TableHelper';
import {actionButtons} from './SettingsGrid';
import SelectGrid from './SelectGrid';
import {EditedRowContext} from './EditedRow';
import {setUnsavedChangesGuard} from '../../utils/UnsavedChanges';

// A page of Settings as a list of the items (only their names) and, next to it, the chosen one in tabs: its own fields
// (DetailFields), its lists (ListGrid) and what is linked to it (LinkedItems, AccessPanel).
//
// An item is edited as a whole: Edit (or Add) makes a draft, every tab changes the draft, one Save sends it. Leaving
// a changed draft asks first, also before another page of Settings (UnsavedChanges). While a row of a list in a tab is
// edited, the draft can't be saved and the other tabs wait: the row would be lost.
//
// help: what the items are for, under the question mark next to the title; itemName: of one item, in the texts ("team"); nameOf(item); tableKey: what is kept until the browser tab is closed (the
// chosen item, the tab, the search); data: null while it is loading; emptyItem: a new item; fields: those of the draft that
// are saved, a name or {field, by(value)} to compare only a part of the value.
// tabs: [{key, label, count(item), existing: true = not for a new item,
//         errors(draft) -> {field: text}: shown by the fields, problem(draft) -> text or null: shown over the tab,
//         render({item, original, editing, change(values), errors, save, cancel})}];
// onSave(draft, original): original = null for a new one; a promise of the saved item, a rejected one leaves the draft
// open; canAdd = false: items are only changed; onDelete(item): a promise; deleteText(item): what deleting it means;
// ownQuestion: onDelete asks itself; whyNotDelete(item): the reason when it can't be deleted, or null;
// rowActions: more actions [{title, icon, onClick(item, place)}], place: of the button, to open a menu at it; one may give a promise of
// an item to choose, inList: true = over the list next to Add, as it makes a new item (Duplicate); toolbarActions: more buttons over the list [{title, icon, onClick}].
// split: true = all the tabs side by side, each under its title, instead of the tabs; or the keys of the tabs shown side by
// side in the place of the first of them, the others stay tabs; an array of keys in it = panels one under the other in
// one column (['details', ['bucketsIds', 'classesIds']]). The first column (Details) takes a third of the width
// (narrow window: one under the other).
// infoTab: the key of a tab (or of combine) whose count is shown in the list after the name, e.g. "QA team (4)".
// notUsed(item): why the item is shown as not used in the list (grey, in italics; the text is its tooltip), or null.
// combine: [{key, label, keys, row}] = the tabs of the keys in one tab (label), one under the other (row: side by side,
// in halves), in the place of the first of them; split may name it by its key (its panels then one under the other).

const NO_ITEMS = [];
const NO_ERRORS = {};
const ROW_EDITED = 'Save or cancel the edited row of the list first';
const NAME_COLUMNS = [{title: 'Name', field: 'name'}];
const SEARCH_COLUMNS = [{title: 'Name', field: 'name'}, {title: 'Description', field: 'description'}];

const collator = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

// null and an empty text are the same; the order of linked items says nothing
const comparable = value => {
    if (value == null || (Array.isArray(value) && value.length === 0))
        return '';
    if (typeof value !== 'object')
        return value;
    return JSON.stringify(Array.isArray(value) && value.every(item => typeof item !== 'object') ? [...value].sort() : value);
};

const sameField = (a, b) => field => {
    const {field: name, by = value => value} = typeof field === 'string' ? {field} : field;
    return comparable(by(a[name])) === comparable(by(b[name]));
};

const itemNameOf = item => item.name;

// the id in the address: a number for the items with numeric ids
const idOf = text => /^\d+$/.test(text) ? Number(text) : text;


// the details narrower than this: their panels one under the other (a container query on the region of the details)
const NARROW = '@container details (max-width: 959px)';
export default function MasterDetail({title, help, itemName, nameOf = itemNameOf, tableKey, data, emptyItem, fields, tabs: allTabs, onSave,
                                         canAdd = true, onDelete, deleteText, ownQuestion = false, whyNotDelete, onRefresh,
                                         rowActions = NO_ITEMS, toolbarActions = NO_ITEMS, columns = NAME_COLUMNS,
                                         searchColumns = SEARCH_COLUMNS, height = AREA_PAGE_HEIGHT, split = false, combine = NO_ITEMS, infoTab, notUsed}) {

    const theme = useTheme();
    const [saved] = useState(() => getTableState(tableKey));
    // the chosen item is in the address (…/buckets/12): a link or a reload opens it; else the last chosen one
    const {itemId} = useParams();
    const [chosenId, setChosenId] = useState(() => itemId != null ? idOf(itemId) : saved.itemId ?? null);
    const [tab, setTab] = useState(saved.tab);
    // {draft, original}; original = null: a new item
    const [edited, setEdited] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [working, setWorking] = useState(false);
    // wrong fields are red after the first try to save
    const [checked, setChecked] = useState(false);
    // what to do once the changed draft is dropped
    const [leaving, setLeaving] = useState(null);
    // a row of a list in the tab is being edited
    const [rowEdited, setRowEdited] = useState(false);

    const first = useMemo(() => (data ?? []).reduce((found, item) =>
        found == null || collator.compare(nameOf(item), nameOf(found)) < 0 ? item : found, null), [data]);
    const chosen = data?.find(({id}) => id === chosenId) ?? first;
    const item = edited?.draft ?? chosen;
    const adding = edited != null && edited.original == null;
    const tabs = adding ? allTabs.filter(({existing}) => existing !== true) : allTabs;
    // Properties: always the last tab
    const ordered = [...tabs.filter(({key}) => key !== 'properties'), ...tabs.filter(({key}) => key === 'properties')];
    // the tabs of combine in one, their panels (members) one under the other
    const panels = combine.reduce((list, {key, label, keys, row}) => {
        const members = keys.map(member => list.find(shown => shown.key === member)).filter(Boolean);
        if (members.length === 0)
            return list;
        const one = {key, label, members, row, count: item => members.reduce((sum, shown) => sum + (shown.count?.(item) ?? 0), 0)};
        const first = list.find(shown => members.includes(shown));
        return list.flatMap(shown => shown === first ? [one] : members.includes(shown) ? [] : [shown]);
    }, ordered);
    const membersOf = shown => shown.members ?? [shown];
    // the tabs side by side: shown together as the first of them
    const splitColumns = split === true ? panels.map(shown => [shown]) : split ? split
        .map(entry => (Array.isArray(entry) ? entry : [entry]).map(key => panels.find(shown => shown.key === key)).filter(Boolean))
        .filter(column => column.length > 0) : NO_ITEMS;
    const together = splitColumns.flat();
    const grouped = together.length > 1;
    const shownTabs = grouped ? panels.filter(shown => shown === together[0] || !together.includes(shown)) : panels;
    const tabOf = key => {
        const panel = panels.find(shown => shown.key === key || membersOf(shown).some(member => member.key === key))?.key ?? key;
        return grouped && together.some(shown => shown.key === panel) ? together[0].key : panel;
    };
    const shownTab = shownTabs.find(({key}) => key === tabOf(tab)) ?? shownTabs[0];
    // the count of infoTab after the name in the list; the search stays on the name
    const info = infoTab != null ? panels.find(({key}) => key === infoTab)?.count : null;
    const listColumns = columns.map(column => column.title !== 'Name' ? column
        : {...column, ...(info != null && {info}), muted: notUsed});

    // another id in the address (back, a link): that item is chosen
    useEffect(() => {
        if (itemId != null && idOf(itemId) !== chosenId)
            setChosenId(idOf(itemId));
    }, [itemId]);

    // the address follows the chosen item (also the first one shown, or another one when the id of the address is gone):
    // written without the router, which would draw the whole page again (slow with a long list, e.g. all users)
    useEffect(() => {
        if (data == null || chosen == null || adding)
            return;
        // the address of the page, without an id at its end (the names of the pages are not numbers)
        const path = window.location.pathname;
        const page = path.replace(/\/$/, '').replace(/\/\d+$/, '');
        const wanted = `${page}/${chosen.id}`;
        if (wanted !== path)
            window.history.replaceState(window.history.state, '', wanted + window.location.search);
    }, [data, chosen?.id, adding, itemId]);

    // the edited item is gone (deleted by someone else, seen after Refresh)
    useEffect(() => {
        if (edited?.original != null && data != null && !working && !data.some(({id}) => id === edited.original.id))
            setEdited(null);
    }, [data, edited, working]);

    const choose = id => {
        setChosenId(id);
        setDeleting(false);
        setTableState(tableKey, {itemId: id});
    };

    const chooseTab = key => {
        setTab(key);
        setTableState(tableKey, {tab: key});
    };

    const changed = edited != null && (rowEdited || !fields.every(sameField(edited.draft, edited.original ?? emptyItem)));

    const close = () => {
        setEdited(null);
        setChecked(false);
    };

    // action: what the user wants to do instead of the edit
    const leave = action => {
        if (working)
            return;
        if (changed)
            setLeaving(() => action);
        else {
            close();
            action();
        }
    };

    // another page of Settings (LeavingLink), and closing or reloading the browser tab
    const leaveRef = useRef(leave);
    leaveRef.current = leave;
    useEffect(() => setUnsavedChangesGuard(proceed => leaveRef.current(proceed)), []);
    useEffect(() => {
        if (!changed)
            return;
        const ask = event => event.preventDefault();
        window.addEventListener('beforeunload', ask);
        return () => window.removeEventListener('beforeunload', ask);
    }, [changed]);

    const edit = original => {
        setDeleting(false);
        setChecked(false);
        setEdited({draft: structuredClone(original ?? emptyItem), original});
    };

    const add = () => leave(() => {
        edit(null);
        // the name comes first
        setTab(allTabs[0].key);
    });

    const change = values => setEdited(current => current != null
        ? {...current, draft: {...current.draft, ...values}} : current);

    // runs a request; refused (the page has shown why): the draft or the question stays
    const run = async (request, done) => {
        if (working)
            return;
        setWorking(true);
        try {
            done(await request());
        } catch (error) {
            if (error != null)
                console.error(error);
        } finally {
            setWorking(false);
        }
    };

    const isWrong = ({errors, problem}) => (errors != null && Object.keys(errors(edited.draft)).length > 0)
        || problem?.(edited.draft) != null;

    const save = () => {
        if (rowEdited)
            return;
        const wrong = tabs.find(isWrong);
        if (wrong != null) {
            setChecked(true);
            setTab(tabOf(wrong.key));
            return;
        }
        if (!adding && !changed) {
            close();
            return;
        }
        run(() => onSave(edited.draft, edited.original), result => {
            close();
            choose(result.id);
        });
    };

    const remove = () => run(() => onDelete(chosen), () => setDeleting(false));

    const runAction = (onClick, row, place) => run(() => Promise.resolve(onClick(row, place)), result => {
        if (result?.id != null)
            choose(result.id);
    });

    const actionsOf = row => [
        onSave != null && {key: 'edit', label: 'Edit', icon: Edit, onClick: () => leave(() => {
            choose(row.id);
            edit(row);
        })},
        ...rowActions.map(({title: label, icon, inList, onClick}) => ({key: label, label, icon, inList, onClick: event => {
            // now: the button is gone once the changes are discarded
            const place = event.currentTarget.getBoundingClientRect();
            leave(() => {
                choose(row.id);
                runAction(onClick, row, place);
            });
        }})),
        onDelete != null && {key: 'delete', label: 'Delete', icon: DeleteOutline,
            disabled: whyNotDelete?.(row) != null, tooltip: whyNotDelete?.(row), onClick: () => leave(() => {
            choose(row.id);
            if (ownQuestion)
                run(() => onDelete(row), () => undefined);
            else
                setDeleting(true);
        })}
    ].filter(Boolean);

    const header = () => {
        if (edited != null)
            return <>
                <Typography variant="h6" noWrap>{adding ? `New ${itemName}` : nameOf(edited.original)}</Typography>
                <Box sx={{flexGrow: 1}}/>
                <Button size="small" color="inherit" disabled={working} onClick={close}>Cancel</Button>
                <Tooltip title={rowEdited ? ROW_EDITED : ''}>
                    <span>
                        <Button size="small" variant="contained" disabled={working || rowEdited || (!adding && !changed)}
                                onClick={save}>Save</Button>
                    </span>
                </Tooltip>
            </>;
        if (chosen == null)
            return null;
        if (deleting)
            return <>
                <Typography noWrap>{`Delete the ${itemName} "${nameOf(chosen)}"? ${deleteText?.(chosen) ?? ''}`}</Typography>
                <Box sx={{flexGrow: 1}}/>
                <Button size="small" color="inherit" disabled={working} onClick={() => setDeleting(false)}>Cancel</Button>
                <Button size="small" variant="contained" color="error" disabled={working} onClick={remove}>Delete</Button>
            </>;
        return <>
            <Typography variant="h6" noWrap sx={{mr: 1}}>{nameOf(chosen)}</Typography>
            {actionButtons(actionsOf(chosen).filter(({inList}) => !inList).map(({inList, ...action}) => action))}
        </>;
    };

    // the panel of a tab: its problem, then what it shows
    const tabBody = shown => <>
        {checked && edited != null && shown.problem?.(item) != null &&
            <Alert severity="error" sx={{borderRadius: 0, flexShrink: 0}}>{shown.problem(item)}</Alert>}
        {/* the key: for another item, or for the edit, the tab starts anew (its search, page, focus) */}
        <Box key={`${shown.key}-${edited != null ? 'edit' : 'view'}-${item.id}`} role="tabpanel"
             aria-label={shown.label} sx={{flex: 1, minHeight: 0, overflow: 'auto'}}>
            <EditedRowContext.Provider value={setRowEdited}>
                {shown.render({
                    item, original: edited?.original, editing: edited != null, change,
                    errors: checked && shown.errors != null ? shown.errors(item) : NO_ERRORS,
                    save, cancel: () => leave(() => undefined)
                })}
            </EditedRowContext.Provider>
        </Box>
    </>;

    // panels one under the other, each under its title
    // panels one under the other, each under its title; a combined one (Available in) under its title, its panels under
    // smaller ones
    const stack = (shownPanels, inner = false) => shownPanels.map((shown, place) =>
        <Box key={shown.key} sx={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column',
            borderTop: place === 0 ? 0 : 1, borderColor: 'divider'}}>
            <Box sx={{...bar, display: 'flex', alignItems: 'center', minHeight: inner ? 36 : 48, px: 3, borderBottom: 1,
                borderColor: 'divider'}}>
                <Typography variant={inner ? 'caption' : 'button'} component={inner ? 'h4' : 'h3'} color="text.secondary"
                            sx={inner ? {textTransform: 'uppercase', fontWeight: 500} : undefined}>
                    {shown.count != null ? `${shown.label} (${shown.count(item)})` : shown.label}
                </Typography>
            </Box>
            {shown.members != null
                ? <Box sx={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}}>{stack(shown.members, true)}</Box>
                : tabBody(shown)}
        </Box>);

    const bar = {backgroundColor: getTableToolbarBackgroundColor(theme), flexShrink: 0};
    // panels side by side, one under the other when the details are narrow: by the width of the details, not of the
    // window (the side panel of the pages takes a part of it); the first panel never narrower than its fields need
    const panelsRow = {flexDirection: 'row', [NARROW]: {flexDirection: 'column'}};
    const panelBorder = index => index === 0 ? {borderWidth: 0}
        : {borderWidth: '0 0 0 1px', [NARROW]: {borderWidth: '1px 0 0 0'}};

    return (
        // in a narrow window the list is over the chosen item
        <Box sx={{height, display: 'flex', flexDirection: {xs: 'column', md: 'row'}}}>
            <Box role="region" aria-label={title} sx={{
                width: {md: 'clamp(310px, 25%, 380px)'}, height: {xs: '40%', md: '100%'}, flexShrink: 0,
                borderColor: 'divider', borderStyle: 'solid', borderWidth: {xs: '0 0 1px 0', md: '0 1px 0 0'}
            }}>
                <SelectGrid
                    title={title}
                    titleHelp={help}
                    columns={listColumns}
                    searchColumns={searchColumns}
                    data={data ?? NO_ITEMS}
                    height="100%"
                    selectable={false}
                    fullPages
                    searchBelow
                    initialSearch={saved.searchText}
                    onSearch={searchText => setTableState(tableKey, {searchText})}
                    activeId={adding ? null : chosen?.id}
                    onActivate={id => (adding || id !== chosen?.id) && leave(() => choose(id))}
                    rowActions={actionsOf}
                    emptyText={data == null ? '' : undefined}
                    toolbar={<>
                        {onRefresh != null &&
                            <Tooltip title="Refresh">
                                <IconButton aria-label="Refresh" onClick={onRefresh}><Refresh/></IconButton>
                            </Tooltip>}
                        {rowActions.filter(({inList}) => inList).map(({title: label, icon: Icon}) =>
                            <Tooltip key={label} title={chosen != null && !adding ? `${label} "${nameOf(chosen)}"` : label}>
                                <span>
                                    <IconButton aria-label={label} disabled={chosen == null || adding || working}
                                                onClick={event => actionsOf(chosen).find(({key}) => key === label).onClick(event)}><Icon/></IconButton>
                                </span>
                            </Tooltip>)}
                        {toolbarActions.map(({title: label, icon: Icon, onClick}) =>
                            <Tooltip key={label} title={label}>
                                <IconButton aria-label={label} onClick={() => leave(onClick)}><Icon/></IconButton>
                            </Tooltip>)}
                        {onSave != null && canAdd &&
                            <Tooltip title="Add">
                                <span><IconButton aria-label="Add" disabled={data == null || working} onClick={add}><AddBox/></IconButton></span>
                            </Tooltip>}
                    </>}
                />
            </Box>
            <Box role="region" aria-label={`Details of the ${itemName}`}
                 sx={{flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', backgroundColor: 'background.paper',
                     containerType: 'inline-size', containerName: 'details'}}>
                <Box sx={{...bar, display: 'flex', alignItems: 'center', gap: 1, height: TABLE_TOOLBAR_HEIGHT, pl: 3, pr: 2, ...TOOLBAR_ICONS}}>
                    {header()}
                </Box>
                {item != null ? <>
                    {shownTabs.length > 1 &&
                        <Tabs value={shownTab.key} onChange={(event, key) => chooseTab(key)} textColor="secondary"
                              indicatorColor="secondary" variant="scrollable" scrollButtons="auto"
                              sx={{...bar, pl: 1, borderBottom: 1, borderColor: 'divider'}}>
                            {shownTabs.map(({key, label, count}) =>
                                <Tab key={key} value={key} disabled={rowEdited && key !== shownTab.key}
                                     label={count != null && !(grouped && key === together[0].key) ? `${label} (${count(item)})` : label}/>)}
                        </Tabs>}
                    {grouped && shownTab === together[0] ?
                        <Box sx={{flex: 1, minHeight: 0, display: 'flex', ...panelsRow}}>
                            {splitColumns.map((column, index) =>
                                <Box key={column[0].key} sx={{
                                    flex: index === 0 ? 1 : 2, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column',
                                    borderColor: 'divider', borderStyle: 'solid', ...panelBorder(index),
                                    // one under the other: the first (Details) as high as its fields, up to a half
                                    ...(index === 0 && {[NARROW]: {flex: '0 1 auto', maxHeight: '50%'}})
                                }}>
                                    {stack(column)}
                                </Box>)}
                        </Box> : shownTab.members != null ?
                            <Box sx={{flex: 1, minHeight: 0, display: 'flex', ...(shownTab.row ? panelsRow : {flexDirection: 'column'})}}>
                                {shownTab.row ? shownTab.members.map((shown, index) =>
                                    <Box key={shown.key} sx={{flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column',
                                        borderColor: 'divider', borderStyle: 'solid', ...panelBorder(index)}}>
                                        {stack([shown])}
                                    </Box>) : stack(shownTab.members)}
                            </Box>
                            : tabBody(shownTab)}
                </> : data != null &&
                    <Typography color="text.secondary" sx={{p: 3}}>{`There is no ${itemName} yet.`}</Typography>}
            </Box>
            <Dialog open={leaving != null} onClose={() => setLeaving(null)}>
                <DialogTitle>Discard the changes?</DialogTitle>
                <DialogContent>
                    <DialogContentText>{`The changes of the ${itemName} haven't been saved.`}</DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setLeaving(null)}>Keep editing</Button>
                    <Button color="error" onClick={() => {
                        setLeaving(null);
                        close();
                        leaving();
                    }}>Discard</Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
