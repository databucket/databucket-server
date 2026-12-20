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
    Category as ClassesIcon,
    FilterAlt as FiltersIcon,
    FolderOpen as ProjectIcon,
    FormatListBulleted as EnumsIcon,
    LocalOffer as TagsIcon,
    PlaylistPlay as TasksIcon,
    Search as SearchIcon,
    ViewColumn as ColumnsIcon,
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
import {getBaseUrl, getSessionUrl} from '../../utils/UrlBuilder';
import {whenLeaving} from '../../utils/UnsavedChanges';

// the items of Settings found by name (admin): endpoint, page of Settings, icon
const SETTINGS_ITEMS = [
    ['classes', 'classes', 'Classes', ClassesIcon], ['enums', 'enums', 'Enums', EnumsIcon], ['tags', 'tags', 'Tags', TagsIcon],
    ['columns', 'columns', 'Columns', ColumnsIcon], ['filters', 'filters', 'Filters', FiltersIcon],
    ['tasks', 'tasks', 'Tasks', TasksIcon]];

// the event of a view chosen in the search for the active bucket: {bucketId, viewId}, BucketDataGrid shows it
export const OPEN_VIEW_EVENT = 'databucket-open-view';

const SECTIONS = ['Buckets', 'Views', 'Pages', 'Settings', 'Projects'];
const PER_SECTION = 8;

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
        ...SETTINGS_ITEMS.map(([endpoint]) => admin ? read(getBaseUrl(endpoint)).catch(() => []) : Promise.resolve([]))
    ]).then(([tree, projects, ...settings]) => ({tree, projects, settings}));
};

// all the items: {key, section, label, secondary, icon, go(navigate, onOpenBucket)}
const itemsOf = ({tree, projects, settings}) => {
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

    SETTINGS_ITEMS.forEach(([, settingsPage, title, icon], i) => (settings[i] ?? []).forEach(item =>
        items.push({key: `s-${settingsPage}-${item.id}`, section: 'Settings', label: item.name, secondary: `Settings › ${title}`,
            icon, go: navigate => navigate(`${getProjectSettingsPath()}/${settingsPage}/${item.id}`)})));

    // another project: only when there is one to switch to
    (projects ?? []).filter(project => project.id !== getActiveProjectId()).forEach(project =>
        items.push({key: `pr${project.id}`, section: 'Projects', label: project.name, secondary: project.description,
            icon: ProjectIcon, go: () => openProject(project.id).catch(error => console.log(error))}));
    return items;
};

// the items for the query in their sections, best first; no query: the buckets last opened (the tabs), else the first ones
const find = (items, text) => {
    const query = text.trim().toLowerCase();
    if (query === '') {
        const buckets = items.filter(({section}) => section === 'Buckets');
        const recent = getLastOpenedBuckets().map(id => buckets.find(item => item.id === id)).filter(Boolean);
        return (recent.length > 0 ? recent : buckets).slice(0, PER_SECTION);
    }
    return SECTIONS.flatMap(section => items
        .filter(item => item.section === section)
        .map(item => ({item, score: score(item.label, query)}))
        .filter(({score}) => score > 0)
        .sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label))
        .slice(0, PER_SECTION)
        .map(({item}) => item));
};

/**
 * Search (Ctrl+K, ⌘K on a Mac, or the button in the bar): buckets, views of buckets, pages, items of Settings (admin) and
 * projects by name; Enter or a click goes there. onOpenBucket(bucket, viewId): in the data, opens the bucket (the address
 * is read only when the page opens); elsewhere the address of the bucket.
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

    const start = () => {
        setText('');
        setIndex(0);
        setData(null);
        setPendingEnter(false);
        setOpen(true);
        load().then(setData).catch(error => {
            console.log(error);
            setData({tree: null, projects: [], settings: []});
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
    const found = useMemo(() => find(items, text), [items, text]);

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
        if (pendingEnter && data != null) {
            setPendingEnter(false);
            if (found[0] != null)
                go(found[0]);
        }
    }, [pendingEnter, data]); // eslint-disable-line react-hooks/exhaustive-deps

    const onKeyDown = event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (found.length > 0)
                setIndex(i => (i + (event.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            if (data == null)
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
                <TextField autoFocus fullWidth placeholder="Buckets, views, pages, settings, projects…" value={text}
                           onChange={event => setText(event.target.value)} onKeyDown={onKeyDown}
                           inputProps={{'aria-label': 'Search', role: 'combobox', 'aria-expanded': true,
                               'aria-controls': 'quick-search-list',
                               'aria-activedescendant': found[index] != null ? `qs-${found[index].key}` : undefined}}
                           InputProps={{startAdornment: <InputAdornment position="start"><SearchIcon/></InputAdornment>}}
                           sx={{'& fieldset': {border: 'none'}, borderBottom: 1, borderColor: 'divider'}}/>
                {data == null && <LinearProgress/>}
                <List id="quick-search-list" role="listbox" dense ref={listRef} sx={{maxHeight: '60vh', overflow: 'auto', py: 0}}>
                    {data != null && found.length === 0 &&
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
