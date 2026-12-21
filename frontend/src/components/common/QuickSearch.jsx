import React, {useEffect, useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {
    Box,
    Dialog,
    IconButton,
    InputAdornment,
    LinearProgress,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    ListSubheader,
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import {
    DataObject as RowIcon,
    FolderOpen as ProjectIcon,
    Search as SearchIcon,
    ViewQuilt as ViewsIcon
} from '@mui/icons-material';
import DataIcon from './BucketsIcon';
import StyledIcon from '../utils/StyledIcon';
import {SETTINGS_PAGES} from '../settings/SettingsPages';
import {managementPages} from '../management/ManagementPages';
import {openProject} from '../utils/AuthHelper';
import {getProjectDataPath, getProjectSettingsPath} from '../../route/AppRouter';
import {
    getActiveProjectId,
    getLastOpenedBuckets,
    hasAdminRole,
    hasProject,
    hasSuperRole,
    setLastActiveView
} from '../../utils/ConfigurationStorage';
import {getGetOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import {getBaseUrl, getDataByIdUrl2, getSessionUrl} from '../../utils/UrlBuilder';
import {whenLeaving} from '../../utils/UnsavedChanges';

// the items of Settings found by name (admin), in the order of the pages: endpoint, page of Settings, the field of the name
const SETTINGS_ITEMS = [
    ['teams', 'teams'], ['users', 'users', 'username'], ['classes', 'classes'], ['svg', 'icons'], ['enums', 'enums'],
    ['groups', 'groups'], ['buckets', 'buckets'], ['tags', 'tags'], ['columns', 'columns'], ['filters', 'filters'],
    ['views', 'views'], ['tasks', 'tasks'], ['task-schedules', 'jobs']
].map(([endpoint, page, field = 'name']) => {
    const [, title, icon] = SETTINGS_PAGES.find(([value]) => value === page);
    return {endpoint, page, field, title, icon};
});

// the event of a view chosen in the search for the active bucket: {bucketId, viewId}, BucketDataGrid shows it
export const OPEN_VIEW_EVENT = 'databucket-open-view';
// the event of a row chosen in the search: BucketDataGrid of its bucket opens its details (takeSearchedRow)
export const OPEN_ROW_EVENT = 'databucket-open-row';
let searchedRow = null;
/** The row chosen in the search for the bucket (once): its id or null. */
export const takeSearchedRow = bucketId => {
    if (searchedRow?.bucketId !== bucketId)
        return null;
    const {rowId} = searchedRow;
    searchedRow = null;
    return rowId;
};

const SECTIONS = ['Rows', 'Buckets', 'Views', 'Pages', 'Settings', 'Management', 'Projects'];
// the users of Management are searched on the server from this many characters
const USER_QUERY_MIN = 2;
const PER_SECTION = 8;

// a row by its id: "15" or "#15" (in the buckets last opened), "orders 15" (in the buckets found by the name)
const ROW_QUERY = /^(?:(.*\S)\s+)?#?(\d{1,18})$/;

const read = url => fetch(url, getGetOptions()).then(handleErrors);

// how well the text matches the query: 3 = starts with it, 2 = contains it, 1 = has its letters in order, 0 = no
const score = (text, query) => {
    const t = text.toLowerCase();
    if (t.startsWith(query))
        return 3;
    if (t.includes(query))
        return 2;
    let i = 0;
    for (const char of t)
        if (char === query[i])
            i++;
    return i === query.length ? 1 : 0;
};

const bucketIcon = bucket => () =>
    <StyledIcon iconName={bucket.iconName} iconColor={bucket.iconColor} iconSvg={bucket.iconSvg}/>;

// the things to go to, read each time the search opens: what the user may open in this project, and Settings for an admin
const load = () => {
    const admin = hasProject() && hasAdminRole();
    return Promise.all([
        hasProject() ? read(getSessionUrl('access-tree')) : Promise.resolve(null),
        read(getSessionUrl('projects')).catch(() => []),
        hasSuperRole() ? read(getBaseUrl('manage/projects')).catch(() => []) : Promise.resolve([]),
        ...SETTINGS_ITEMS.map(({endpoint}) => admin ? read(getBaseUrl(endpoint)).catch(() => []) : Promise.resolve([]))
    ]).then(([tree, projects, allProjects, ...settings]) => ({tree, projects, allProjects, settings}));
};

// all the items: {key, section, label, secondary, icon, go(navigate, onOpenBucket)}
const itemsOf = ({tree, projects, allProjects, settings}) => {
    const items = [];
    const buckets = tree?.buckets ?? [];
    const open = (bucket, viewId) => (navigate, onOpenBucket) => {
        if (viewId != null)
            setLastActiveView(bucket.id, viewId);
        if (onOpenBucket != null)
            onOpenBucket(bucket, viewId);
        else
            navigate(`${getProjectDataPath()}/bucket/${encodeURIComponent(bucket.name)}`);
    };
    buckets.forEach(bucket => {
        const groups = (tree.groups ?? []).filter(group => group.bucketsIds?.includes(bucket.id)).map(({name}) => name);
        items.push({key: `b${bucket.id}`, id: bucket.id, section: 'Buckets', label: bucket.name,
            secondary: groups.join(', '), icon: bucketIcon(bucket), bucket: true, go: open(bucket)});
    });
    (tree?.views ?? []).forEach(view => buckets
        .filter(bucket => view.bucketsIds?.includes(bucket.id) || view.classesIds?.includes(bucket.classId))
        .forEach(bucket => items.push({key: `v${view.id}-${bucket.id}`, section: 'Views', label: `${bucket.name} › ${view.name}`,
            secondary: view.description, icon: ViewsIcon, bucket: true, go: open(bucket, view.id)})));

    const page = (key, label, secondary, icon, to) =>
        items.push({key, section: 'Pages', label, secondary, icon, go: navigate => navigate(to)});
    if (hasProject())
        page('p-data', 'Data', null, DataIcon, getProjectDataPath());
    if (hasProject() && hasAdminRole())
        SETTINGS_PAGES.forEach(([value, label, icon]) =>
            page(`p-s-${value}`, `Settings › ${label}`, null, icon, `${getProjectSettingsPath()}/${value}`));
    if (hasSuperRole())
        managementPages().forEach(({value, label, icon, to}) => page(`p-m-${value}`, `Management › ${label}`, null, icon, to));

    SETTINGS_ITEMS.forEach(({page: settingsPage, field, title, icon}, i) => (settings[i] ?? []).forEach(item =>
        items.push({key: `s-${settingsPage}-${item.id}`, section: 'Settings', label: item[field] ?? '', secondary: `Settings › ${title}`,
            icon, go: navigate => navigate(`${getProjectSettingsPath()}/${settingsPage}/${item.id}`)})));
    const projectsPage = managementPages().find(({value}) => value === 'projects');
    (allProjects ?? []).forEach(project =>
        items.push({key: `m-p-${project.id}`, section: 'Management', label: project.name ?? '', secondary: 'Management › Projects',
            icon: projectsPage.icon, go: navigate => navigate(`${projectsPage.to}/${project.id}`)}));

    // another project: only when there is one to switch to
    (projects ?? []).filter(project => project.id !== getActiveProjectId()).forEach(project =>
        items.push({key: `pr${project.id}`, section: 'Projects', label: project.name, secondary: project.description,
            icon: ProjectIcon, go: () => openProject(project.id).catch(error => console.log(error))}));
    return items;
};

// the buckets in which a row is looked for: {query, id, buckets: [{id, name, iconName…}]}, or null when the text isn't one
const rowQuery = (tree, text) => {
    const match = ROW_QUERY.exec(text.trim());
    const buckets = tree?.buckets ?? [];
    if (match == null || buckets.length === 0)
        return null;
    const [, name, id] = match;
    let found;
    if (name == null) {
        const recent = getLastOpenedBuckets().map(bucketId => buckets.find(bucket => bucket.id === bucketId)).filter(Boolean);
        found = recent.length > 0 ? recent : buckets;
    } else {
        const query = name.toLowerCase();
        found = buckets.map(bucket => ({bucket, score: score(bucket.name, query)}))
            .filter(({score}) => score > 0)
            .sort((a, b) => b.score - a.score || a.bucket.name.localeCompare(b.bucket.name))
            .map(({bucket}) => bucket);
    }
    return found.length > 0 ? {query: text.trim(), id, buckets: found.slice(0, PER_SECTION)} : null;
};

// a few properties of a row, to tell it: "name: Anna, city: Kraków"
const preview = properties => Object.entries(properties ?? {})
    .filter(([, value]) => value != null && typeof value !== 'object')
    .slice(0, 4)
    .map(([key, value]) => `${key}: ${value}`)
    .join(', ');

const rowItem = (bucket, row) => ({
    key: `r${bucket.id}-${row.id}`, section: 'Rows', label: `${bucket.name} › ${row.id}`, secondary: preview(row.properties),
    icon: RowIcon, bucket: true, go: (navigate, onOpenBucket) => {
        if (onOpenBucket != null) {
            searchedRow = {bucketId: bucket.id, rowId: row.id};
            onOpenBucket(bucket, null, true);
        } else
            navigate(`${getProjectDataPath()}/bucket/${encodeURIComponent(bucket.name)}/data/${row.id}`);
    }
});

// a user of Management found on the server (super)
const userItem = user => {
    const usersPage = managementPages().find(({value}) => value === 'users');
    return {key: `m-u-${user.id}`, section: 'Management', label: user.username,
        secondary: `Management › Users${user.email ? ` · ${user.email}` : ''}`, icon: usersPage.icon,
        go: navigate => navigate(`${usersPage.to}/${user.id}`)};
};

// what is looked for on the server, read a moment after the typing stops: {key, read() → Promise of {Rows, Management}}
const remoteQuery = (tree, text) => {
    const rows = rowQuery(tree, text);
    const query = text.trim();
    const users = hasSuperRole() && query.length >= USER_QUERY_MIN ? query : null;
    if (rows == null && users == null)
        return null;
    return {
        key: query,
        read: () => Promise.all([
            rows == null ? [] : Promise.all(rows.buckets.map(bucket =>
                read(getDataByIdUrl2(encodeURIComponent(bucket.name), rows.id))
                    // one id gives the row, an id that isn't there an empty list
                    .then(row => row != null && !Array.isArray(row) ? rowItem(bucket, row) : null)
                    .catch(() => null))),
            users == null ? [] : read(getBaseUrl(`manage/users?search=${encodeURIComponent(users)}&limit=${PER_SECTION}`))
                .then(found => found.map(userItem))
                .catch(() => [])
        ]).then(([rowItems, userItems]) => ({Rows: rowItems.filter(Boolean), Management: userItems}))
    };
};

// the least score of what the server found: a row by its id, a user by the name or email containing the text
const REMOTE_SCORE = 2;

// the items for the query in their sections, best first, those found on the server (by section) before the others;
// the sections with the best items first (otherwise in their order); the letters in order alone ("dm" in "demo") only
// when nothing has the text itself, so that they don't push down what does;
// no query: the buckets last opened (the tabs), else the first ones
const find = (items, text, remote = {}) => {
    const query = text.trim().toLowerCase();
    if (query === '') {
        const buckets = items.filter(({section}) => section === 'Buckets');
        const recent = getLastOpenedBuckets().map(id => buckets.find(item => item.id === id)).filter(Boolean);
        return (recent.length > 0 ? recent : buckets).slice(0, PER_SECTION);
    }
    const sections = SECTIONS.map(section => [
        ...(remote[section] ?? []).map(item => ({item, score: Math.max(REMOTE_SCORE, score(item.label, query))})),
        ...items
            .filter(item => item.section === section)
            .map(item => ({item, score: score(item.label, query)}))
            .filter(({score}) => score > 0)
            .sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label))
    ]);
    const best = Math.max(0, ...sections.flat().map(({score}) => score));
    const least = best > 1 ? 2 : 1;
    return sections
        .map(found => found.filter(({score}) => score >= least).slice(0, PER_SECTION))
        .map((found, order) => ({found, order, top: Math.max(0, ...found.map(({score}) => score))}))
        .sort((a, b) => b.top - a.top || a.order - b.order)
        .flatMap(({found}) => found.map(({item}) => item));
};

/**
 * Search (Ctrl+K, ⌘K on a Mac, or the button in the bar): buckets, views of buckets, pages, items of Settings (admin),
 * projects and users of Management (super; the users searched on the server) and projects by name, a row by its id;
 * Enter or a click goes there.
 * onOpenBucket(bucket, viewId, row): in the data, opens the bucket, with row its row chosen (takeSearchedRow; the address
 * is read only when the page opens); elsewhere the address of the bucket or of the row.
 */
export default function QuickSearch({onOpenBucket}) {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [data, setData] = useState(null);
    const [text, setText] = useState('');
    const [index, setIndex] = useState(0);
    const listRef = useRef(null);
    // Enter before the items were read: the first one found is opened once they are
    const [pendingEnter, setPendingEnter] = useState(false);
    // what was found on the server for the text: {key, found: {Rows, Management}}
    const [remote, setRemote] = useState(null);

    const start = () => {
        setText('');
        setIndex(0);
        setData(null);
        setPendingEnter(false);
        setRemote(null);
        setOpen(true);
        load().then(setData).catch(error => {
            console.log(error);
            setData({tree: null, projects: [], allProjects: [], settings: []});
        });
    };

    useEffect(() => {
        const onKey = event => {
            if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                if (!open)
                    start();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [open]);

    const items = useMemo(() => data != null ? itemsOf(data) : [], [data]);
    const wanted = useMemo(() => data != null ? remoteQuery(data.tree, text) : null, [data, text]);
    useEffect(() => {
        if (wanted == null)
            return;
        let current = true;
        const timer = setTimeout(() => wanted.read().then(found => current && setRemote({key: wanted.key, found})), 250);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [wanted]);
    const rowsReading = wanted != null && remote?.key !== wanted.key;
    const found = useMemo(() => find(items, text, wanted != null && remote?.key === wanted.key ? remote.found : {}),
        [items, text, wanted, remote]);

    // in braces: an effect must return nothing (scrollIntoView gives a promise in newer browsers)
    useEffect(() => {
        setIndex(0);
    }, [text]);
    useEffect(() => {
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({block: 'nearest'});
    }, [index]);

    // unsaved changes are asked about first; in the data a bucket asks itself (as a click in the side panel)
    const go = item => {
        setOpen(false);
        if (item.bucket && onOpenBucket != null)
            item.go(navigate, onOpenBucket);
        else
            whenLeaving(() => item.go(navigate, onOpenBucket));
    };

    useEffect(() => {
        if (pendingEnter && data != null && !rowsReading) {
            setPendingEnter(false);
            if (found[0] != null)
                go(found[0]);
        }
    }, [pendingEnter, data, rowsReading]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (found.length > 0)
                setIndex(i => (i + (event.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (data == null || rowsReading)
                setPendingEnter(true);
            else if (found[index] != null)
                go(found[index]);
        }
    };

    const mac = /Mac|iPhone|iPad/.test(navigator.platform);

    return (
        <>
            <Tooltip title={`Search (${mac ? '⌘' : 'Ctrl+'}K)`}>
                <IconButton color="inherit" aria-label="Search" aria-keyshortcuts="Control+K Meta+K" onClick={start}>
                    <SearchIcon/>
                </IconButton>
            </Tooltip>
            <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm"
                    PaperProps={{"aria-label": "Search", sx: {position: "fixed", top: 64, m: 0}}}>
                <TextField autoFocus fullWidth placeholder="Buckets, views, pages, settings, projects, a row: 15 or orders 15…" value={text}
                           onChange={event => setText(event.target.value)} onKeyDown={onKeyDown}
                           inputProps={{'aria-label': 'Search', role: 'combobox', 'aria-expanded': true,
                               'aria-controls': 'quick-search-list',
                               'aria-activedescendant': found[index] != null ? `qs-${found[index].key}` : undefined}}
                           InputProps={{startAdornment: <InputAdornment position="start"><SearchIcon/></InputAdornment>}}
                           sx={{'& fieldset': {border: 'none'}, borderBottom: 1, borderColor: 'divider'}}/>
                {(data == null || rowsReading) && <LinearProgress/>}
                <List id="quick-search-list" role="listbox" dense ref={listRef} sx={{maxHeight: '60vh', overflow: 'auto', py: 0}}>
                    {data != null && !rowsReading && found.length === 0 &&
                        <Typography sx={{p: 2}} color="text.secondary">{text.trim() === '' ? 'No buckets.' : 'Nothing found.'}</Typography>}
                    {found.map((item, i) => {
                        const Icon = item.icon;
                        const first = i === 0 || found[i - 1].section !== item.section;
                        return (
                            <React.Fragment key={item.key}>
                                {first && <ListSubheader role="presentation" sx={{lineHeight: '32px'}}>
                                    {text.trim() === '' ? 'Recent buckets' : item.section}
                                </ListSubheader>}
                                <ListItemButton id={`qs-${item.key}`} role="option" aria-selected={i === index}
                                                data-active={i === index} selected={i === index}
                                                onMouseMove={() => i !== index && setIndex(i)} onClick={() => go(item)}>
                                    <ListItemIcon sx={{minWidth: 40}}><Icon fontSize="small"/></ListItemIcon>
                                    <ListItemText primary={item.label} secondary={item.secondary || null}
                                                  primaryTypographyProps={{noWrap: true}} secondaryTypographyProps={{noWrap: true}}/>
                                </ListItemButton>
                            </React.Fragment>
                        );
                    })}
                </List>
                <Box sx={{px: 2, py: 0.75, borderTop: 1, borderColor: 'divider'}}>
                    <Typography variant="caption" color="text.secondary">↑ ↓ to choose · Enter to open · Esc to close</Typography>
                </Box>
            </Dialog>
        </>
    );
}
