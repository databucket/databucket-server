import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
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
    TextField,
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

// A page of Settings as a list of the items (only their names) and, next to it, the chosen one in tabs: its own fields
// (DetailFields) and what is linked to it (LinkedItems).
//
// An item is edited as a whole: Edit (or Add) makes a draft, every tab changes the draft, one Save sends it. Leaving
// a changed draft asks first.
//
// itemName: of one item, in the texts ("team"); tableKey: what is kept until the browser tab is closed (the chosen item,
// the tab, the search); data: null while it is loading; emptyItem: a new item; fields: those of the draft that are saved.
// tabs: [{key, label, count(item), errors(draft) -> {field: text},
//         render({item, original, editing, change(values), errors, save, cancel})}];
// onSave(draft, original): original = null for a new one; a promise of the saved item, a rejected one leaves the draft
// open; onDelete(item): a promise; deleteText(item): what deleting it means;
// rowActions: more actions [{title, icon, onClick(item)}].

const NO_ITEMS = [];
const NO_ERRORS = {};
const NAME_COLUMNS = [{title: 'Name', field: 'name'}];
const SEARCH_COLUMNS = [{title: 'Name', field: 'name'}, {title: 'Description', field: 'description'}];

const collator = new Intl.Collator(undefined, {numeric: true, sensitivity: 'base'});

// null and an empty text are the same; the order of linked items says nothing
const comparable = value => Array.isArray(value) ? JSON.stringify([...value].sort()) : value ?? '';

export default function MasterDetail({title, itemName, tableKey, data, emptyItem, fields, tabs, onSave, onDelete, deleteText,
                                         onRefresh, rowActions = NO_ITEMS, columns = NAME_COLUMNS,
                                         searchColumns = SEARCH_COLUMNS, height = '100vh'}) {

    const theme = useTheme();
    const [saved] = useState(() => getTableState(tableKey));
    const [chosenId, setChosenId] = useState(saved.itemId ?? null);
    const [tab, setTab] = useState(saved.tab);
    // {draft, original}; original = null: a new item
    const [edited, setEdited] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [working, setWorking] = useState(false);
    // wrong fields are red after the first try to save
    const [checked, setChecked] = useState(false);
    // what to do once the changed draft is dropped
    const [leaving, setLeaving] = useState(null);

    const first = useMemo(() => (data ?? []).reduce((found, item) =>
        found == null || collator.compare(item.name, found.name) < 0 ? item : found, null), [data]);
    const chosen = data?.find(({id}) => id === chosenId) ?? first;
    const item = edited?.draft ?? chosen;
    const adding = edited != null && edited.original == null;
    const shownTab = tabs.find(({key}) => key === tab) ?? tabs[0];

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

    const changed = edited != null && fields.some(field =>
        comparable(edited.draft[field]) !== comparable((edited.original ?? emptyItem)[field]));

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

    const edit = original => {
        setDeleting(false);
        setChecked(false);
        setEdited({draft: structuredClone(original ?? emptyItem), original});
    };

    const add = () => leave(() => {
        edit(null);
        // the name comes first
        setTab(tabs[0].key);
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

    const save = () => {
        const wrong = tabs.find(({errors}) => errors != null && Object.keys(errors(edited.draft)).length > 0);
        if (wrong != null) {
            setChecked(true);
            setTab(wrong.key);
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

    const actionsOf = row => [
        onSave != null && {key: 'edit', label: 'Edit', icon: Edit, onClick: () => leave(() => {
            choose(row.id);
            edit(row);
        })},
        ...rowActions.map(({title: label, icon, onClick}) => ({key: label, label, icon, onClick: () => leave(() => onClick(row))})),
        onDelete != null && {key: 'delete', label: 'Delete', icon: DeleteOutline, onClick: () => leave(() => {
            choose(row.id);
            setDeleting(true);
        })}
    ].filter(Boolean);

    const header = () => {
        if (edited != null)
            return <>
                <Typography variant="h6" noWrap>{adding ? `New ${itemName}` : edited.original.name}</Typography>
                <Box sx={{flexGrow: 1}}/>
                <Button size="small" color="inherit" disabled={working} onClick={close}>Cancel</Button>
                <Button size="small" variant="contained" disabled={working || (!adding && !changed)} onClick={save}>Save</Button>
            </>;
        if (chosen == null)
            return null;
        if (deleting)
            return <>
                <Typography noWrap>{`Delete the ${itemName} "${chosen.name}"? ${deleteText?.(chosen) ?? ''}`}</Typography>
                <Box sx={{flexGrow: 1}}/>
                <Button size="small" color="inherit" disabled={working} onClick={() => setDeleting(false)}>Cancel</Button>
                <Button size="small" variant="contained" color="error" disabled={working} onClick={remove}>Delete</Button>
            </>;
        return <>
            <Typography variant="h6" noWrap sx={{mr: 1}}>{chosen.name}</Typography>
            {actionButtons(actionsOf(chosen))}
        </>;
    };

    const bar = {backgroundColor: getTableToolbarBackgroundColor(theme), flexShrink: 0};

    return (
        // in a narrow window the list is over the chosen item
        <Box sx={{height, display: 'flex', flexDirection: {xs: 'column', md: 'row'}}}>
            <Box role="region" aria-label={title} sx={{
                width: {md: 'clamp(260px, 25%, 380px)'}, height: {xs: '40%', md: '100%'}, flexShrink: 0,
                borderColor: 'divider', borderStyle: 'solid', borderWidth: {xs: '0 0 1px 0', md: '0 1px 0 0'}
            }}>
                <SelectGrid
                    title={title}
                    columns={columns}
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
                        {onSave != null &&
                            <Tooltip title="Add">
                                <span><IconButton aria-label="Add" disabled={data == null || working} onClick={add}><AddBox/></IconButton></span>
                            </Tooltip>}
                        {onRefresh != null &&
                            <Tooltip title="Refresh">
                                <IconButton aria-label="Refresh" onClick={onRefresh}><Refresh/></IconButton>
                            </Tooltip>}
                    </>}
                />
            </Box>
            <Box role="region" aria-label={`Details of the ${itemName}`}
                 sx={{flex: 1, minWidth: 0, minHeight: 0, display: 'flex', flexDirection: 'column', backgroundColor: 'background.paper'}}>
                <Box sx={{...bar, display: 'flex', alignItems: 'center', gap: 1, height: TABLE_TOOLBAR_HEIGHT, pl: 3, pr: 2, ...TOOLBAR_ICONS}}>
                    {header()}
                </Box>
                {item != null ? <>
                    <Tabs value={shownTab.key} onChange={(event, key) => chooseTab(key)} textColor="secondary"
                          indicatorColor="secondary" variant="scrollable" scrollButtons="auto"
                          sx={{...bar, pl: 1, borderBottom: 1, borderColor: 'divider'}}>
                        {tabs.map(({key, label, count}) =>
                            <Tab key={key} value={key} label={count != null ? `${label} (${count(item)})` : label}/>)}
                    </Tabs>
                    {/* the key: for another item, or for the edit, the tab starts anew (its search, page, focus) */}
                    <Box key={`${shownTab.key}-${edited != null ? 'edit' : 'view'}-${item.id}`} role="tabpanel"
                         aria-label={shownTab.label} sx={{flex: 1, minHeight: 0, overflow: 'auto'}}>
                        {shownTab.render({
                            item, original: edited?.original, editing: edited != null, change,
                            errors: checked && shownTab.errors != null ? shownTab.errors(item) : NO_ERRORS,
                            save, cancel: () => leave(() => undefined)
                        })}
                    </Box>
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

/** What is wrong with the text fields of DetailFields: {field: text}. */
export const fieldErrors = (fields, item) => Object.fromEntries(fields.map(({field, required, max}) => {
    const value = item[field] ?? '';
    return [field, required && value.trim() === '' ? 'Required'
        : max != null && value.length > max ? `Up to ${max} characters` : null];
}).filter(([, error]) => error != null));

/**
 * The tab with the fields of the item itself: name and value, when edited a text field in the place of the value; then
 * who created and changed it, and when. fields: [{title, field, required, max, multiline}].
 */
export function DetailFields({fields, item, editing, change, errors, save, cancel}) {
    const firstInput = useRef(null);

    useEffect(() => {
        if (editing)
            firstInput.current?.focus();
    }, [editing]);

    const line = (title, value, isInput) => (
        <React.Fragment key={title}>
            <Typography variant="body2" color="text.secondary" sx={{pt: isInput ? '10px' : 0}}>{title}</Typography>
            <Typography variant="body2" component="div" sx={{overflowWrap: 'anywhere', whiteSpace: 'pre-wrap'}}>{value}</Typography>
        </React.Fragment>
    );
    const when = (at, by) => at != null && `${new Date(at).toLocaleString()}${by ? `, ${by}` : ''}`;
    const created = when(item.createdAt, item.createdBy);
    const modified = when(item.modifiedAt, item.modifiedBy);

    return (
        <Box component="form" noValidate autoComplete="off"
             onSubmit={event => {
                 event.preventDefault();
                 if (editing)
                     save();
             }}
             onKeyDown={event => event.key === 'Escape' && editing && cancel()}
             sx={{p: 3, display: 'grid', gridTemplateColumns: '130px minmax(0, 640px)', columnGap: 2, rowGap: 1.5}}>
            {fields.map(({title, field, multiline}, index) => line(title, editing
                ? <TextField fullWidth size="small" variant="outlined" value={item[field] ?? ''} multiline={multiline}
                             minRows={multiline ? 2 : undefined} inputRef={index === 0 ? firstInput : undefined}
                             inputProps={{'aria-label': title}} InputProps={{sx: {fontSize: 'inherit'}}}
                             error={errors[field] != null} helperText={errors[field]}
                             onChange={event => change({[field]: event.target.value})}/>
                : item[field] || '–', editing))}
            {created && line('Created', created)}
            {modified && line('Modified', modified)}
            {/* Enter in a text field saves: the form needs a button for it */}
            {editing && <button type="submit" hidden/>}
        </Box>
    );
}

/** How many of the linked items are in the list (a user may have left the project). */
export const linkedCount = (data, ids) => {
    const linked = new Set(ids);
    return (data ?? []).filter(({id}) => linked.has(id)).length;
};

/**
 * The tab with the items linked to the chosen one: only they are shown; when edited, all of them with checkboxes, those
 * linked so far at the top. columns: as of SettingsGrid; data: all the items that may be linked.
 */
export function LinkedItems({columns, data, ids, originalIds, editing, onChange, emptyText}) {
    const shown = useMemo(() => {
        const linked = new Set(ids);
        return (data ?? NO_ITEMS).filter(({id}) => editing || linked.has(id));
    }, [data, ids, editing]);

    return <SelectGrid
        columns={columns}
        data={shown}
        height="100%"
        fullPages
        selectable={editing}
        multiple
        selectedIds={ids}
        firstIds={editing ? originalIds : undefined}
        onSelect={(changedIds, checked) => {
            const next = new Set(ids);
            changedIds.forEach(id => checked ? next.add(id) : next.delete(id));
            onChange([...next]);
        }}
        emptyText={data == null ? '' : emptyText}
    />;
}
