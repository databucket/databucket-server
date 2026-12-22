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
    Tab,
    Tabs,
    TextField,
    Tooltip,
    Typography
} from '@mui/material';
import {
    DataObject as RowIcon,
    FolderOpen as ProjectIcon,
    ManageSearch as DataSearchIcon,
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
import {getGetOptions, getPostOptions} from '../../utils/TableHelper';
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

// the event of a text found in the data of a bucket: BucketDataGrid of the bucket searches it (takeSearchedText)
export const SEARCH_TEXT_EVENT = 'databucket-search-text';
let searchedText = null;
/** The text to search for in the bucket, chosen in the search (once), or null; it waits until the bucket is shown. */
export const takeSearchedText = bucketId => {
    if (searchedText?.bucketId !== bucketId)
        return null;
    const {text} = searchedText;
    searchedText = null;
    return text;
};

// the rows found by a text, after the things found by name
const IN_DATA = 'In the data';
const SECTIONS = ['Rows', 'Buckets', 'Views', 'Pages', 'Settings', 'Management', 'Projects'];
// what is looked through: everything or one area ({value, label, shown}); an item has the area it belongs to
const AREAS = [
    {value: 'all', label: 'All', shown: () => true},
    {value: 'data', label: 'Data', shown: hasProject},
    {value: 'settings', label: 'Settings', shown: () => hasProject() && hasAdminRole()},
    {value: 'management', label: 'Management', shown: hasSuperRole}
];
// a text is searched in the data of all buckets from this many characters (as the server: DataSearchService), after a
// longer pause in typing: it reads whole tables
const DATA_QUERY_MIN = 3;
const DATA_QUERY_MAX = 200;
const DATA_QUERY_DELAY = 700;
// the users of Management are searched on the server from this many characters
const USER_QUERY_MIN = 2;
const PER_SECTION = 8;
// in one area there is more room for its items (the server finds at most 20 users)
const PER_SECTION_AREA = 20;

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

// all the items: {key, section, area, label, secondary, icon, go(navigate, onOpenBucket)}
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
        items.push({key: `b${bucket.id}`, id: bucket.id, section: 'Buckets', area: 'data', label: bucket.name,
            secondary: groups.join(', '), icon: bucketIcon(bucket), bucket: true, go: open(bucket)});
    });
    (tree?.views ?? []).forEach(view => buckets
        .filter(bucket => view.bucketsIds?.includes(bucket.id) || view.classesIds?.includes(bucket.classId))
        .forEach(bucket => items.push({key: `v${view.id}-${bucket.id}`, section: 'Views', area: 'data', label: `${bucket.name} › ${view.name}`,
            secondary: view.description, icon: ViewsIcon, bucket: true, go: open(bucket, view.id)})));

    const page = (key, area, label, secondary, icon, to) =>
        items.push({key, section: 'Pages', area, label, secondary, icon, go: navigate => navigate(to)});
    if (hasProject())
        page('p-data', 'data', 'Data', null, DataIcon, getProjectDataPath());
    if (hasProject() && hasAdminRole())
        SETTINGS_PAGES.forEach(([value, label, icon]) =>
            page(`p-s-${value}`, 'settings', `Settings › ${label}`, null, icon, `${getProjectSettingsPath()}/${value}`));
    if (hasSuperRole())
        managementPages().forEach(({value, label, icon, to}) => page(`p-m-${value}`, 'management', `Management › ${label}`, null, icon, to));

    SETTINGS_ITEMS.forEach(({page: settingsPage, field, title, icon}, i) => (settings[i] ?? []).forEach(item =>
        items.push({key: `s-${settingsPage}-${item.id}`, section: 'Settings', area: 'settings', label: item[field] ?? '', secondary: `Settings › ${title}`,
            icon, go: navigate => navigate(`${getProjectSettingsPath()}/${settingsPage}/${item.id}`)})));
    const projectsPage = managementPages().find(({value}) => value === 'projects');
    (allProjects ?? []).forEach(project =>
        items.push({key: `m-p-${project.id}`, section: 'Management', area: 'management', label: project.name ?? '', secondary: 'Management › Projects',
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

// the values of the properties, also of the nested ones: [["address.city", "Kraków"], …]
const flat = (value, path = '') => value == null ? []
    : typeof value === 'object' ? Object.entries(value).flatMap(([key, item]) => flat(item, path === '' ? key : `${path}.${key}`))
        : [[path, value]];

// a few properties of a row, to tell it: "name: Anna, city: Kraków"; those with the text found first
const preview = (properties, text = null) => {
    const values = text == null ? Object.entries(properties ?? {}).filter(([, value]) => value != null && typeof value !== 'object')
        : flat(properties);
    const has = ([, value]) => String(value).toLowerCase().includes(text.toLowerCase());
    return (text == null ? values : [...values.filter(has), ...values.filter(value => !has(value))])
        .slice(0, 4)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ');
};

const rowItem = (bucket, row, text = null) => ({
    key: `r${bucket.id}-${row.id}`, section: 'Rows', area: 'data', label: `${bucket.name} › ${row.id}`,
    secondary: preview(row.properties, text),
    icon: RowIcon, bucket: true, go: (navigate, onOpenBucket) => {
        if (onOpenBucket != null) {
            searchedRow = {bucketId: bucket.id, rowId: row.id};
            onOpenBucket(bucket, null, true);
        } else
            navigate(`${getProjectDataPath()}/bucket/${encodeURIComponent(bucket.name)}/data/${row.id}`);
    }
});

// what the text search found: each bucket with the number of its rows (opens the table with the text in its search) and
// its first rows; then the buckets that take too long to read here
const dataItems = ({found, notSearched}, tree, text) => {
    const buckets = new Map((tree?.buckets ?? []).map(bucket => [bucket.id, bucket]));
    const openWithText = bucket => (navigate, onOpenBucket) => {
        searchedText = {bucketId: bucket.id, text};
        if (onOpenBucket != null)
            onOpenBucket(bucket, null, false, true);
        else
            navigate(`${getProjectDataPath()}/bucket/${encodeURIComponent(bucket.name)}`);
    };
    const bucketItem = (bucket, secondary) => ({key: `t${bucket.id}`, section: IN_DATA, area: 'data', label: bucket.name, secondary,
        icon: bucketIcon(bucket), bucket: true, go: openWithText(bucket)});
    return [
        ...found.filter(({bucketId}) => buckets.has(bucketId)).flatMap(({bucketId, count, more, rows}) => {
            const bucket = buckets.get(bucketId);
            return [bucketItem(bucket, `${more ? `more than ${count}` : count} ${count === 1 && !more ? 'row' : 'rows'}`),
                ...rows.map(row => ({...rowItem(bucket, row, text), key: `t${bucketId}-${row.id}`, section: IN_DATA, nested: true}))];
        }),
        ...notSearched.filter(id => buckets.has(id)).map(id =>
            bucketItem(buckets.get(id), 'Not searched here (it takes too long): open it to search in its table'))
    ];
};

// a user of Management found on the server (super)
const userItem = user => {
    const usersPage = managementPages().find(({value}) => value === 'users');
    return {key: `m-u-${user.id}`, section: 'Management', area: 'management', label: user.username,
        secondary: `Management › Users${user.email ? ` · ${user.email}` : ''}`, icon: usersPage.icon,
        go: navigate => navigate(`${usersPage.to}/${user.id}`)};
};

// what is looked for by id or name on the server, read a moment after the typing stops: {key, read() → Promise of {Rows, Management}}
const remoteQuery = (tree, text, area) => {
    const rows = area === 'all' || area === 'data' ? rowQuery(tree, text) : null;
    const query = text.trim();
    const users = hasSuperRole() && (area === 'all' || area === 'management') && query.length >= USER_QUERY_MIN ? query : null;
    if (rows == null && users == null)
        return null;
    return {
        key: `${area} ${query}`,
        read: () => Promise.all([
            rows == null ? [] : Promise.all(rows.buckets.map(bucket =>
                read(getDataByIdUrl2(encodeURIComponent(bucket.name), rows.id))
                    // one id gives the row, an id that isn't there an empty list
                    .then(row => row != null && !Array.isArray(row) ? rowItem(bucket, row) : null)
                    .catch(() => null))),
            users == null ? [] : read(getBaseUrl(`manage/users?search=${encodeURIComponent(users)}&limit=${area === 'all' ? PER_SECTION : PER_SECTION_AREA}`))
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
// no query: the buckets last opened (the tabs), else the first ones; in Settings and Management their pages
const find = (allItems, text, area, remote = {}) => {
    const items = area === 'all' ? allItems : allItems.filter(item => item.area === area);
    const perSection = area === 'all' ? PER_SECTION : PER_SECTION_AREA;
    const query = text.trim().toLowerCase();
    if (query === '') {
        if (area === 'settings' || area === 'management')
            return items.filter(({section}) => section === 'Pages');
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
        .map(found => found.filter(({score}) => score >= least).slice(0, perSection))
        .map((found, order) => ({found, order, top: Math.max(0, ...found.map(({score}) => score))}))
        .sort((a, b) => b.top - a.top || a.order - b.order)
        .flatMap(({found}) => found.map(({item}) => item));
};

const PLACEHOLDERS = {
    all: 'Buckets, views, pages, settings, projects, a row: 15 or orders 15…',
    data: 'Buckets, views, a row: 15 or orders 15, a text in the data of all buckets…',
    settings: 'Pages and items of Settings: classes, tags, filters, users…',
    management: 'Projects and users of Management…'
};

/**
 * Search (Ctrl+K, ⌘K on a Mac, or the button in the bar): buckets, views of buckets, pages, items of Settings (admin),
 * projects and users of Management (super; the users searched on the server) and projects by name, a row by its id;
 * Enter or a click goes there. The tabs (Tab, Shift+Tab) narrow it to one area; in Data the text is also searched in the
 * data of all buckets (in All only when it is asked for: it reads whole tables).
 * onOpenBucket(bucket, viewId, row, text): in the data, opens the bucket, with row its row chosen (takeSearchedRow; the
 * address is read only when the page opens), with text the text searched in its table (takeSearchedText); elsewhere the
 * address of the bucket or of the row.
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
    const [area, setArea] = useState('all');
    // what was found for the text in the data of the buckets: {text, result} or {text, error}
    const [inData, setInData] = useState(null);
    const inputRef = useRef(null);

    const start = () => {
        setText('');
        setIndex(0);
        setData(null);
        setPendingEnter(false);
        setRemote(null);
        setArea('all');
        setInData(null);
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
    const wanted = useMemo(() => data != null ? remoteQuery(data.tree, text, area) : null, [data, text, area]);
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

    const dataText = text.trim();
    const dataSearch = data?.tree?.buckets?.length > 0 && dataText.length >= DATA_QUERY_MIN && dataText.length <= DATA_QUERY_MAX;
    useEffect(() => {
        if (!open || area !== 'data' || !dataSearch || inData?.text === dataText)
            return;
        let current = true;
        const timer = setTimeout(() => fetch(getSessionUrl('search-data'), getPostOptions({text: dataText}))
            .then(handleErrors)
            .then(result => current && setInData({text: dataText, result}))
            .catch(error => {
                console.log(error);
                if (current)
                    setInData({text: dataText, error: true});
            }), DATA_QUERY_DELAY);
        return () => {
            current = false;
            clearTimeout(timer);
        };
    }, [open, area, dataSearch, dataText]); // eslint-disable-line react-hooks/exhaustive-deps
    const dataReading = area === 'data' && dataSearch && inData?.text !== dataText;

    const found = useMemo(() => {
        const named = find(items, text, area, wanted != null && remote?.key === wanted.key ? remote.found : {});
        if (area === 'data' && dataSearch && inData?.text === dataText && inData.result != null) {
            const rows = new Set(named.filter(({section}) => section === 'Rows').map(({label}) => label));
            // a row found by its id isn't repeated
            return [...named, ...dataItems(inData.result, data.tree, dataText).filter(item => !item.nested || !rows.has(item.label))];
        }
        return area === 'all' && dataSearch
            ? [...named, {key: 'in-data', section: IN_DATA, label: `Search the data of all buckets for “${dataText}”`,
                icon: DataSearchIcon, choose: () => setArea('data')}]
            : named;
    }, [items, data, text, dataText, dataSearch, area, wanted, remote, inData]);
    const nothing = found.every(({choose}) => choose != null);

    // in braces: an effect must return nothing (scrollIntoView gives a promise in newer browsers)
    useEffect(() => {
        setIndex(0);
    }, [text, area]);
    useEffect(() => {
        listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({block: 'nearest'});
    }, [index]);

    // unsaved changes are asked about first; in the data a bucket asks itself (as a click in the side panel)
    const go = item => {
        if (item.choose != null) {
            item.choose();
            inputRef.current?.focus();
            return;
        }
        setOpen(false);
        if (item.bucket && onOpenBucket != null)
            item.go(navigate, onOpenBucket);
        else
            whenLeaving(() => item.go(navigate, onOpenBucket));
    };

    useEffect(() => {
        if (pendingEnter && data != null && !rowsReading && (found[0] != null || !dataReading)) {
            setPendingEnter(false);
            if (found[0] != null)
                go(found[0]);
        }
    }, [pendingEnter, data, rowsReading, dataReading]); // eslint-disable-line react-hooks/exhaustive-deps

    const areas = AREAS.filter(({shown}) => shown());
    const changeArea = value => {
        setPendingEnter(false);
        setArea(value);
    };

    const onKeyDown = event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (found.length > 0)
                setIndex(i => (i + (event.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
        } else if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) {
            // the next or the previous area, as the text is typed
            event.preventDefault();
            const at = areas.findIndex(({value}) => value === area);
            changeArea(areas[(at + (event.shiftKey ? areas.length - 1 : 1)) % areas.length].value);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (data == null || rowsReading || (dataReading && found[index] == null))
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
                <TextField autoFocus fullWidth placeholder={PLACEHOLDERS[area]} value={text} inputRef={inputRef}
                           onChange={event => setText(event.target.value)} onKeyDown={onKeyDown}
                           inputProps={{'aria-label': 'Search', role: 'combobox', 'aria-expanded': true,
                               'aria-controls': 'quick-search-list',
                               'aria-activedescendant': found[index] != null ? `qs-${found[index].key}` : undefined}}
                           InputProps={{startAdornment: <InputAdornment position="start"><SearchIcon/></InputAdornment>}}
                           sx={{'& fieldset': {border: 'none'}, borderBottom: 1, borderColor: 'divider'}}/>
                <Tabs value={area} onChange={(event, value) => {
                    changeArea(value);
                    inputRef.current?.focus();
                }} aria-label="Search in" variant="scrollable" scrollButtons={false}
                      sx={{minHeight: 36, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': {minHeight: 36, py: 0, textTransform: 'none'}}}>
                    {areas.map(({value, label}) => <Tab key={value} value={value} label={label} tabIndex={-1}/>)}
                </Tabs>
                {(data == null || rowsReading || dataReading) && <LinearProgress/>}
                <List id="quick-search-list" role="listbox" dense ref={listRef} sx={{maxHeight: '60vh', overflow: 'auto', py: 0}}>
                    {data != null && !rowsReading && !dataReading && nothing &&
                        <Typography sx={{p: 2}} color="text.secondary">{text.trim() === '' ? 'No buckets.' : 'Nothing found.'}</Typography>}
                    {found.map((item, i) => {
                        const Icon = item.icon;
                        const first = i === 0 || found[i - 1].section !== item.section;
                        return (
                            <React.Fragment key={item.key}>
                                {first && <ListSubheader role="presentation" sx={{lineHeight: '32px'}}>
                                    {text.trim() === '' && item.section === 'Buckets' ? 'Recent buckets' : item.section}
                                </ListSubheader>}
                                <ListItemButton id={`qs-${item.key}`} role="option" aria-selected={i === index}
                                                data-active={i === index} selected={i === index}
                                                onMouseMove={() => i !== index && setIndex(i)} onClick={() => go(item)}
                                                sx={item.nested ? {pl: 5} : undefined}>
                                    <ListItemIcon sx={{minWidth: 40}}><Icon fontSize="small"/></ListItemIcon>
                                    <ListItemText primary={item.label} secondary={item.secondary || null}
                                                  primaryTypographyProps={{noWrap: true}} secondaryTypographyProps={{noWrap: true}}/>
                                </ListItemButton>
                            </React.Fragment>
                        );
                    })}
                    {dataReading && <Typography sx={{px: 2, py: 1.5}} color="text.secondary">Searching the data of all buckets…</Typography>}
                    {area === 'data' && dataSearch && inData?.text === dataText && inData.error &&
                        <Typography sx={{px: 2, py: 1.5}} color="error">The data could not be searched.</Typography>}
                </List>
                <Box sx={{px: 2, py: 0.75, borderTop: 1, borderColor: 'divider'}}>
                    <Typography variant="caption" color="text.secondary">↑ ↓ to choose · Enter to open{areas.length > 1 ? ' · Tab for the next area' : ''} · Esc to close</Typography>
                </Box>
            </Dialog>
        </>
    );
}
