import React, {useContext, useRef, useState} from "react";
import {CollectionsBookmark, UploadFile} from "@mui/icons-material";
import {Box, Button, Checkbox, FormHelperText, ListItemIcon, ListItemText, Menu, MenuItem, TextField, useTheme} from "@mui/material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getButtonColor} from "../../utils/TableHelper";
import SvgContext from "../../context/svgs/SvgContext";
import {ICON_FONTS, ICON_TEXT_MAX, ICON_TEXT_SIZES, iconParts, iconWithTexts, parseCustomSvg, prepareSvgIcon, SVG_MAX_LENGTH, toSvgElement} from "../utils/SvgHelper";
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
        return 'Load an SVG file or paste its markup in the tab SVG';
    if (structure.length > SVG_MAX_LENGTH)
        return `Up to ${SVG_MAX_LENGTH / 1024} KB`;
    return toSvgElement(structure) == null ? 'Not an SVG picture' : null;
};

// where to load the picture from, when edited: a file or the library of Databucket; another load replaces the picture,
// the texts stay
function LoadControl({item, change, image}) {
    const inputRef = useRef(null);
    const [libraryAnchor, setLibraryAnchor] = useState(null);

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
                <Button size="small" variant="outlined" startIcon={<UploadFile/>} onClick={() => inputRef.current.click()}>
                    From file
                </Button>
                <Button size="small" variant="outlined" startIcon={<CollectionsBookmark/>}
                        onClick={event => setLibraryAnchor(event.currentTarget)}>
                    From library
                </Button>
        </Box>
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

// a text at the top, in the center or at the bottom of the picture, written into the markup of the icon
const textField = (title, place) => ({
    title, field: place, help: `Up to ${ICON_TEXT_MAX} characters, e.g. DOP. Written into the SVG of the icon.`,
    edit: ({item, change, readOnly}) => {
        const {picture, ...texts} = iconParts(item.structure);
        return <TextField fullWidth size="small" variant="outlined" value={texts[place]}
                          disabled={!readOnly && toSvgElement(item.structure) == null}
                          InputProps={{readOnly}} inputProps={{maxLength: ICON_TEXT_MAX, 'aria-label': title}}
                          placeholder={readOnly ? '–' : 'None'}
                          onChange={event => change({structure: iconWithTexts(picture, {...texts, [place]: event.target.value})})}/>;
    }
});

// the font or the size of all the texts, written into the markup of the icon
const optionField = (title, key, options) => ({
    title, field: key,
    edit: ({item, change, readOnly}) => {
        const {picture, ...texts} = iconParts(item.structure);
        return <TextField select size="small" variant="outlined" sx={{minWidth: 160}} value={texts[key]}
                          disabled={!readOnly && toSvgElement(item.structure) == null} InputProps={{readOnly}}
                          inputProps={{'aria-label': title}}
                          onChange={event => change({structure: iconWithTexts(picture, {...texts, [key]: event.target.value})})}>
            {options.map(({value, text, family}) => <MenuItem key={value} value={value} sx={{fontFamily: family}}>{text}</MenuItem>)}
        </TextField>;
    }
});

export default function SvgTab() {

    const theme = useTheme();
    const checkColor = useCheckColor();
    const {svgs, fetchSvgs, addSvg, editSvg, removeSvg} = useContext(SvgContext);
    useLoaded(svgs, fetchSvgs);

    const {save, remove, messageBox} = useItemRequests({
        path: 'svg', fields: FIELDS, onAdded: addSvg, onEdited: editSvg, onRemoved: removeSvg
    });

    const image = (svg, size) => (
        <Box component="span" sx={{display: 'inline-flex', verticalAlign: 'middle', '& svg': {width: size, height: size}}}>
            {parseCustomSvg(svg.structure, getButtonColor(theme))}
        </Box>
    );

    const details = [
        {title: 'Name', field: 'name', required: true, min: 3, max: 200},
        textField('Text top', 'top'),
        textField('Text center', 'center'),
        {
            title: 'Cut out', field: 'cutOut', help: 'The text in the center is cut out of the picture, as the B of Databucket: for a filled shape.',
            edit: ({item, change, readOnly}) => {
                const {picture, ...texts} = iconParts(item.structure);
                return <Checkbox sx={{ml: -1}} color={checkColor} checked={texts.cutOut}
                                 disabled={readOnly || texts.center === ''} inputProps={{'aria-label': 'Cut out'}}
                                 onChange={event => change({structure: iconWithTexts(picture, {...texts, cutOut: event.target.checked})})}/>;
            }
        },
        textField('Text bottom', 'bottom'),
        optionField('Font', 'font', ICON_FONTS),
        optionField('Text size', 'size', ICON_TEXT_SIZES.map(size => ({value: size, text: `${size}%`}))),
        {title: 'Load', field: 'load', edit: props => <LoadControl {...props} image={image}/>},
        // in a dashed frame: only a frame, not a part of the picture
        {title: 'Image', field: 'structure', edit: ({item, error}) => <>
            <Box role="img" aria-label="Icon preview" sx={{width: 120, height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px dashed', borderColor: 'text.disabled', borderRadius: 1}}>
                {image(item, 96)}
            </Box>
            {error != null && <FormHelperText error>{error}</FormHelperText>}
        </>}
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
                }]}
                onRefresh={fetchSvgs}
                onSave={save}
                onDelete={remove}
                deleteText={() => 'The objects that use it keep their copy.'}
            />
            {messageBox}
        </>
    );
}
