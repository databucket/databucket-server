import React, {useContext, useState} from 'react';
import {
    Box,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    Link,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableRow,
    Tabs,
    Tooltip,
    Typography
} from '@mui/material';
import {Check, Close, ContentCopy} from '@mui/icons-material';
import AccessContext from '../../context/access/AccessContext';
import BucketInfoIcon from '../common/BucketInfoIcon';
import StyledIcon from '../utils/StyledIcon';
import ViewGrid from '../utils/ViewGrid';
import {copyToClipboard} from '../../utils/MarkdownTable';
import LeavingLink from '../utils/LeavingLink';
import {hasAdminRole} from '../../utils/ConfigurationStorage';
import {getProjectSettingsPath} from '../../route/AppRouter';

// What is needed to use the bucket in a test or through the API: its id and class, the tags with their ids and the
// properties of its class with their paths and allowed values. Only to read; `tags`: null = not shown (the view feature
// Available tags is off).

const TYPES = {string: 'String', numeric: 'Numeric', datetime: 'Datetime', date: 'Date', time: 'Time', boolean: 'Boolean', select: 'Enum'};

const COPIED_FOR = 1500;

// the name of an item of Settings: for an admin a link to it there (e.g. Settings > Buckets > this bucket), else a text
const SettingsLink = ({page, id, children}) => hasAdminRole() && id != null
    ? <Tooltip title={`Open in Settings > ${page[0].toUpperCase()}${page.slice(1)}`} disableInteractive describeChild>
        <Link component={LeavingLink} to={`${getProjectSettingsPath()}/${page}/${id}`} color="secondary" underline="hover">{children}</Link>
    </Tooltip>
    : children;

// a value with a button that copies it; the icon says that it is done; link: the value as a link to it in Settings
const CopiedValue = ({value, label, link}) => {
    const [result, setResult] = useState(null);
    const copy = () => copyToClipboard(String(value))
        .then(() => setResult('Copied'), () => setResult('The browser did not allow copying'))
        .then(() => setTimeout(() => setResult(null), COPIED_FOR));
    return (
        <Box component="span" sx={{display: 'inline-flex', alignItems: 'center', gap: 0.5, maxWidth: '100%'}}>
            <Box component="span" sx={{overflow: 'hidden', textOverflow: 'ellipsis'}}>
                {link != null ? <SettingsLink {...link}>{value}</SettingsLink> : value}
            </Box>
            <Tooltip title={result ?? label} disableInteractive>
                <IconButton size="small" aria-label={`${label} ${value}`} onClick={copy} sx={{p: 0.25, color: 'text.secondary'}}>
                    {result === 'Copied' ? <Check sx={{fontSize: 16}}/> : <ContentCopy sx={{fontSize: 16}}/>}
                </IconButton>
            </Tooltip>
        </Box>
    );
};

const Nothing = ({children}) => <Typography variant="body2" color="text.secondary" sx={{p: 3}}>{children}</Typography>;

const TAG_COLUMNS = [
    {title: 'Id', field: 'id', type: 'numeric', width: 110, render: tag => <CopiedValue value={tag.id} label="Copy the id"/>},
    {title: 'Name', field: 'name'},
    {title: 'Description', field: 'description'}
];

// "NEW (New order), PAID": the stored values, with their texts where they differ
const enumValues = items => (items ?? [])
    .map(item => item.text != null && item.text !== '' && item.text !== item.value ? `${item.value} (${item.text})` : item.value)
    .join(', ');

// view: the view shown in the table (a link to it in Settings, for an admin)
export default function BucketInfoDialog({bucket, tags, view}) {
    const {classes, enums} = useContext(AccessContext);
    const [open, setOpen] = useState(false);
    const [tab, setTab] = useState('bucket');
    // the next view may be without the tags
    const shownTab = tab === 'tags' && tags == null ? 'bucket' : tab;

    const dataClass = classes?.find(item => item.id === bucket.classId);
    const indexed = bucket.indexedProperties ?? [];
    const properties = (dataClass?.configuration ?? []).map((property, index) => ({
        ...property,
        key: property.uuid ?? index,
        typeName: TYPES[property.type] ?? property.type,
        values: property.enumId != null ? enumValues(enums?.find(item => item.id === property.enumId)?.items) : '',
        indexed: indexed.some(item => item.path === property.path)
    }));

    const propertyColumns = [
        {title: 'Name', field: 'title'},
        {title: 'Path', field: 'path', minWidth: 180, render: property => <CopiedValue value={property.path} label="Copy the path"/>},
        {title: 'Type', field: 'typeName', width: 100},
        {title: 'Values', field: 'values', minWidth: 220, render: property => <span title={property.values}>{property.values}</span>},
        {title: 'Indexed', field: 'indexed', type: 'boolean'}
    ];

    const about = [
        ['Name', <CopiedValue value={bucket.name} label="Copy the name" link={{page: 'buckets', id: bucket.id}}/>],
        ['Id', bucket.id],
        ['Description', bucket.description],
        ['Class', dataClass != null && <>
            <SettingsLink page="classes" id={dataClass.id}>{dataClass.name}</SettingsLink>
            {dataClass.description ? ` – ${dataClass.description}` : ''}
        </>],
        ['View', view != null && <SettingsLink page="views" id={view.id}>{view.name}</SettingsLink>],
        ['Data history', bucket.history ? 'on' : 'off']
    ].filter(([, value]) => value != null && value !== '' && value !== false);

    return (
        <>
            <Tooltip title="Bucket info">
                <IconButton onClick={() => setOpen(true)}><BucketInfoIcon/></IconButton>
            </Tooltip>
            {/* without HTTPS the text is copied through a hidden field, which needs the focus the dialog would take back */}
            <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="md" disableEnforceFocus>
                <DialogTitle sx={{display: 'flex', alignItems: 'center', gap: 1, py: 1}}>
                    <StyledIcon iconName={bucket.iconName} iconColor={bucket.iconColor} iconSvg={bucket.iconSvg}/>
                    <span>Bucket info</span>
                    <Tabs value={shownTab} onChange={(event, value) => setTab(value)} textColor="secondary" indicatorColor="secondary"
                          sx={{position: 'absolute', left: '50%', transform: 'translateX(-50%)'}}>
                        <Tab value="bucket" label="Bucket"/>
                        {tags != null && <Tab value="tags" label="Tags"/>}
                        <Tab value="properties" label="Properties"/>
                    </Tabs>
                    <Box sx={{flexGrow: 1}}/>
                    <Tooltip title="Close">
                        <IconButton onClick={() => setOpen(false)} size="small"><Close/></IconButton>
                    </Tooltip>
                </DialogTitle>
                {/* the same height for every tab; a longer table scrolls itself, so that its header stays */}
                <DialogContent dividers sx={{height: '42vh', p: 0}}>
                    {shownTab === 'bucket' &&
                        <Table size="small" aria-label="Bucket" sx={{my: 2, '& td, & th': {border: 0, py: 0.5}}}>
                            <TableBody>
                                {about.map(([name, value]) =>
                                    <TableRow key={name}>
                                        <TableCell component="th" scope="row" sx={{width: 150, pl: 3, color: 'text.secondary'}}>{name}</TableCell>
                                        <TableCell sx={{pr: 3}}>{value}</TableCell>
                                    </TableRow>)}
                            </TableBody>
                        </Table>}
                    {shownTab === 'tags' && (tags.length > 0 ? <ViewGrid columns={TAG_COLUMNS} data={tags} maxHeight="100%"/>
                        : <Nothing>No tags for this bucket.</Nothing>)}
                    {shownTab === 'properties' && (properties.length > 0
                        ? <ViewGrid columns={propertyColumns} data={properties} rowId="key" sorting={false} maxHeight="100%"/>
                        : <Nothing>{dataClass == null ? 'The bucket has no class, which would describe its data.'
                            : `The class ${dataClass.name} has no properties.`}</Nothing>)}
                </DialogContent>
                <DialogActions sx={{minHeight: 44}}/>
            </Dialog>
        </>
    );
}
