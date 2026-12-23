import React, {useContext, useEffect, useRef, useState} from "react";
import {Apps, Interests, UploadFile} from "@mui/icons-material";
import {Box, Button, Checkbox, FormControlLabel, FormHelperText, IconButton, Typography, ListItemIcon, ListItemText, Menu, MenuItem, Popover, TextField, Tooltip, useTheme} from "@mui/material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getButtonColor} from "../../utils/TableHelper";
import SvgContext from "../../context/svgs/SvgContext";
import BucketsContext from "../../context/buckets/BucketsContext";
import EnumsContext from "../../context/enums/EnumsContext";
import {notUsedBy, usedInTab} from "../utils/Usage";
import {ICON_FONTS, ICON_PICTURE_SIZES, ICON_TEXT_MAX, ICON_TEXT_SIZES, iconParts, iconWithTexts, parseCustomSvg, prepareSvgIcon, SVG_MAX_LENGTH, toSvgElement} from "../utils/SvgHelper";
import IconPreviews from "../utils/IconPreviews";
import MasterDetail from "../utils/MasterDetail";
import DetailFields, {fieldErrors} from "../utils/DetailFields";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";
import {useCheckColor} from "../utils/SettingsGrid";
import {ICON_LIBRARY} from "../../utils/IconLibrary";

const FIELDS = ['name', 'structure'];
const EMPTY = {name: '', structure: ''};

// what is wrong with the markup of an icon, or null
const structureError = structure => {
    if ((structure ?? '').trim() === '')
        return 'Write a text, load a picture or paste the markup of an SVG in the tab SVG';
    if (structure.length > SVG_MAX_LENGTH)
        return `Up to ${SVG_MAX_LENGTH / 1024} KB`;
    return toSvgElement(structure) == null ? 'Not an SVG picture' : null;
};

// the icons a bucket, view… can have (the Material Icons font) as SVG pictures, loaded when first asked for
function MaterialIcons({anchor, onClose, onPick, image}) {
    const [icons, setIcons] = useState(null);
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (anchor != null && icons == null)
            import("../../utils/MaterialIconSvgs").then(module => setIcons(module.MATERIAL_ICON_SVGS));
    }, [anchor, icons]);

    const words = search.trim().toLowerCase().replace(/\s+/g, '_');
    const shown = (icons ?? []).filter(([name]) => name.includes(words));
    return <Popover open={anchor != null} anchorEl={anchor} onClose={onClose}
                    anchorOrigin={{vertical: 'bottom', horizontal: 'right'}} transformOrigin={{vertical: 'top', horizontal: 'right'}}>
        <Box sx={{p: 1.5, width: 412}}>
            <TextField autoFocus fullWidth size="small" variant="outlined" placeholder="Search" value={search}
                       inputProps={{'aria-label': 'Search icons'}} onChange={event => setSearch(event.target.value)}/>
            <Box sx={{display: 'flex', flexWrap: 'wrap', mt: 1, height: 280, overflowY: 'auto', alignContent: 'flex-start'}}>
                {icons == null && <Typography variant="body2" color="text.secondary" sx={{p: 1}}>Loading…</Typography>}
                {icons != null && shown.length === 0 &&
                    <Typography variant="body2" color="text.secondary" sx={{p: 1}}>No icon matches</Typography>}
                {shown.map(([name, svg]) =>
                    <Tooltip key={name} title={name} disableInteractive>
                        <IconButton aria-label={name} onClick={() => onPick(svg, name)}>
                            {image({structure: svg}, 24)}
                        </IconButton>
                    </Tooltip>)}
            </Box>
        </Box>
    </Popover>;
}

// where to load the picture from, when edited: the icons of the application (Material), a shape of the library of
// Databucket or a file;
// another load replaces the picture, the texts stay
function LoadControl({item, change, image}) {
    const inputRef = useRef(null);
    const [libraryAnchor, setLibraryAnchor] = useState(null);
    const [iconsAnchor, setIconsAnchor] = useState(null);

    const takePicture = (picture, name) => {
        change({structure: iconWithTexts(picture, iconParts(item.structure)), pictureError: null,
            ...((item.name ?? '').trim() === '' && {name})});
    };

    const loadFile = async event => {
        const file = event.target.files[0];
        // the same file can be chosen again
        event.target.value = '';
        if (file == null)
            return;
        try {
            takePicture(prepareSvgIcon(await file.text()), file.name.replace(/\.svg$/i, ''));
        } catch (problem) {
            change({structure: item.structure, pictureError: `${file.name}: ${typeof problem === 'string' ? problem : problem.message}`});
        }
    };

    return <>
        <Box sx={{display: 'flex', gap: 1, flexWrap: 'wrap', pt: '6px'}}>
                <Tooltip title="Material Icons: the icons of buckets, views…" disableInteractive>
                    <Button size="small" variant="outlined" startIcon={<Apps/>}
                            onClick={event => setIconsAnchor(event.currentTarget)}>
                        Material
                    </Button>
                </Tooltip>
                <Button size="small" variant="outlined" startIcon={<Interests/>}
                        onClick={event => setLibraryAnchor(event.currentTarget)}>
                    Shape
                </Button>
                <Button size="small" variant="outlined" startIcon={<UploadFile/>} onClick={() => inputRef.current.click()}>
                    File
                </Button>
        </Box>
        <MaterialIcons anchor={iconsAnchor} onClose={() => setIconsAnchor(null)} image={image}
                       onPick={(svg, name) => {
                           setIconsAnchor(null);
                           takePicture(prepareSvgIcon(svg), name);
                       }}/>
        {item.pictureError != null && <FormHelperText error>{item.pictureError}</FormHelperText>}
        <input ref={inputRef} accept="image/svg+xml,.svg" type="file" onChange={loadFile} style={{display: 'none'}}/>
        <Menu anchorEl={libraryAnchor} open={libraryAnchor != null} onClose={() => setLibraryAnchor(null)}
              anchorOrigin={{vertical: 'bottom', horizontal: 'right'}} transformOrigin={{vertical: 'top', horizontal: 'right'}}>
            {ICON_LIBRARY.map(({name, svg}) =>
                <MenuItem key={name} onClick={() => {
                    setLibraryAnchor(null);
                    takePicture(prepareSvgIcon(svg), name);
                }}>
                    <ListItemIcon>{image({structure: svg}, 24)}</ListItemIcon>
                    <ListItemText>{name}</ListItemText>
                </MenuItem>)}
        </Menu>
    </>;
}

const SIZE_OPTIONS = ICON_TEXT_SIZES.map(size => ({value: size, text: `${size}%`}));

// a text at the top, in the center or at the bottom, with its font and size, at the top and the bottom whether it lies
// on the picture (over) or makes it smaller, and whether it is cut out of the picture; written into the markup of the icon
const textField = (title, place, checkColor) => ({
    title, field: place, help: `Up to ${ICON_TEXT_MAX} characters, e.g. DOP.` + (place !== 'center'
        ? ' Over picture: the text lies on the picture, otherwise the picture is made smaller for it.' : '')
        + ' Cut out: the letters are cut out of the picture, as the B of Databucket (for a filled shape).',
    edit: ({item, change, readOnly}) => {
        const {picture, ...parts} = iconParts(item.structure);
        const part = parts[place];
        const set = values => change({structure: iconWithTexts(picture, {...parts, [place]: {...part, ...values}})});
        const select = (label, key, options, width) =>
            <TextField select size="small" variant="outlined" sx={{width, flexShrink: 0}} value={part[key]}
                       InputProps={{readOnly}} inputProps={{'aria-label': `${title}: ${label}`}}
                       onChange={event => set({[key]: event.target.value})}>
                {options.map(({value, text, family}) =>
                    <MenuItem key={value} value={value} sx={{fontFamily: family}}>{text}</MenuItem>)}
            </TextField>;
        return <Box sx={{display: 'flex', gap: 1}}>
            <TextField fullWidth size="small" variant="outlined" value={part.text}
                       InputProps={{readOnly}} inputProps={{maxLength: ICON_TEXT_MAX, 'aria-label': title}}
                       placeholder={readOnly ? '–' : 'None'} onChange={event => set({text: event.target.value})}/>
            {select('font', 'font', ICON_FONTS, 150)}
            {select('size', 'size', SIZE_OPTIONS, 100)}
            {/* the center text lies on the picture anyway: only its room, so that the selects stay in columns */}
            <FormControlLabel sx={{mr: 0, ml: 0.5, whiteSpace: 'nowrap', flexShrink: 0,
                ...(place === 'center' && {visibility: 'hidden'})}} label="Over picture" aria-hidden={place === 'center'}
                              control={<Checkbox size="small" color={checkColor} checked={part.over}
                                                 disabled={readOnly || place === 'center'}
                                                 onChange={event => set({over: event.target.checked, ...(!event.target.checked && {cutOut: false})})}/>}/>
            {/* only from a picture the text lies on */}
            <FormControlLabel sx={{mr: 0, ml: 0.5, whiteSpace: 'nowrap', flexShrink: 0}} label="Cut out"
                              control={<Checkbox size="small" color={checkColor} checked={part.cutOut}
                                                 disabled={readOnly || picture === '' || (place !== 'center' && !part.over)}
                                                 onChange={event => set({cutOut: event.target.checked})}/>}/>
        </Box>;
    }
});

export default function SvgTab() {

    const theme = useTheme();
    const checkColor = useCheckColor();
    const {svgs, fetchSvgs, addSvg, editSvg, removeSvg} = useContext(SvgContext);
    const {buckets, fetchBuckets} = useContext(BucketsContext);
    const {enums, fetchEnums} = useContext(EnumsContext);
    useLoaded(svgs, fetchSvgs);
    useLoaded(buckets, fetchBuckets);
    useLoaded(enums, fetchEnums);

    const {save, remove, messageBox} = useItemRequests({
        path: 'svg', fields: FIELDS, onAdded: addSvg, onEdited: editSvg, onRemoved: removeSvg
    });

    const image = (svg, size, color = getButtonColor(theme)) => (
        <Box component="span" sx={{display: 'inline-flex', verticalAlign: 'middle', '& svg': {width: size, height: size}}}>
            {parseCustomSvg(svg.structure, color)}
        </Box>
    );

    const details = [
        {title: 'Name', field: 'name', required: true, min: 3, max: 200},
        textField('Text top', 'top', checkColor),
        textField('Text center', 'center', checkColor),
        textField('Text bottom', 'bottom', checkColor),
        {title: 'Load', field: 'load', edit: props => <LoadControl {...props} image={image}/>},
        {
            title: 'Picture size', field: 'pictureSize', help: 'Of the room the texts leave for it.',
            edit: ({item, change, readOnly}) => {
                const {picture, ...parts} = iconParts(item.structure);
                return <TextField select size="small" variant="outlined" sx={{width: 100}} value={parts.pictureSize}
                                  disabled={!readOnly && picture === ''} InputProps={{readOnly}} inputProps={{'aria-label': 'Picture size'}}
                                  onChange={event => change({structure: iconWithTexts(picture, {...parts, pictureSize: event.target.value})})}>
                    {ICON_PICTURE_SIZES.map(size => <MenuItem key={size} value={size}>{`${size}%`}</MenuItem>)}
                </TextField>;
            }
        },
        // in a dashed frame: only a frame, not a part of the picture
        {title: 'Image', field: 'structure', edit: ({item, error}) => <>
            <Box sx={{display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 2}}>
                <Box role="img" aria-label="Icon preview" sx={{width: 120, height: 120, display: 'flex', alignItems: 'center',
                    justifyContent: 'center', border: '1px dashed', borderColor: 'text.disabled', borderRadius: 1}}>
                    {image(item, 96)}
                </Box>
                <IconPreviews svg={item.structure ?? ''} sx={{ml: 3}}/>
            </Box>
            {error != null && <FormHelperText error>{error}</FormHelperText>}
        </>}
    ];

    // they keep a copy of the icon: the same one by its name, or by its picture when it has another name now
    const isIcon = (icon, {name, structure}) => icon?.svg != null && (icon.name === name || icon.svg === structure);
    const usedBy = [
        {type: 'Bucket', page: 'buckets', data: buckets, uses: ({icon}, item) => isIcon(icon, item)},
        {type: 'Enum', page: 'enums', data: enums, uses: ({items}, item) => (items ?? []).some(({icon}) => isIcon(icon, item))}
    ];

    return (
        <>
            <MasterDetail
                title="Icons"
                help="Your own SVG icons, for buckets and the items of enums, next to the built-in Material icons."
                itemName="icon"
                tableKey={getProjectTableKey('settings-svg')}
                columns={[
                    {field: 'structure', sorting: false, searchable: false, width: 50, render: svg => image(svg, 24)},
                    {title: 'Name', field: 'name'}
                ]}
                data={svgs}
                emptyItem={EMPTY}
                fields={FIELDS}
                notUsed={notUsedBy(usedBy, 'Not used in any bucket or enum')}
                tabs={[{
                    key: 'details', label: 'Details',
                    errors: draft => {
                        const errors = fieldErrors(details.filter(({field}) => field === 'name'), draft);
                        const problem = structureError(draft.structure);
                        return problem != null ? {...errors, structure: problem} : errors;
                    },
                    // Load only when edited
                    render: props => <DetailFields fields={props.editing ? details : details.filter(({field}) => field !== 'load')} {...props}/>
                }, {
                    key: 'svg', label: 'SVG',
                    errors: draft => {
                        const problem = structureError(draft.structure);
                        return problem != null ? {structure: problem} : {};
                    },
                    render: ({item, editing, change, errors}) => <Box sx={{p: 3}}>
                        <TextField fullWidth multiline minRows={12} size="small" value={item.structure ?? ''}
                                   InputProps={{readOnly: !editing, sx: {fontFamily: 'monospace', fontSize: 13}}}
                                   inputProps={{'aria-label': 'SVG', spellCheck: false}}
                                   error={errors.structure != null} helperText={errors.structure ??
                            (editing ? 'The markup of the icon; the picture in Details follows it.' : null)}
                                   onChange={event => change({structure: event.target.value})}/>
                    </Box>
                }, usedInTab(usedBy)]}
                onRefresh={() => [fetchSvgs, fetchBuckets, fetchEnums].forEach(read => read())}
                onSave={save}
                onDelete={remove}
                deleteText={() => 'The objects that use it keep their copy.'}
            />
            {messageBox}
        </>
    );
}
