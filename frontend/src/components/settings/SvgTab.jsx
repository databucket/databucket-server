import React, {useContext, useRef, useState} from "react";
import {CollectionsBookmark, UploadFile} from "@mui/icons-material";
import {Box, Button, FormHelperText, ListItemIcon, ListItemText, Menu, MenuItem, TextField, useTheme} from "@mui/material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getButtonColor} from "../../utils/TableHelper";
import SvgContext from "../../context/svgs/SvgContext";
import {ICON_TEXT_MAX, iconParts, iconWithTexts, parseCustomSvg, prepareSvgIcon, SVG_MAX_LENGTH, toSvgElement} from "../utils/SvgHelper";
import MasterDetail from "../utils/MasterDetail";
import DetailFields, {fieldErrors} from "../utils/DetailFields";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";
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

// the picture of the icon in a dashed frame (only a frame, not a part of it) and, when edited, where to load another
// one from: a file or the library of Databucket; another load replaces the picture, the texts stay
function PictureControl({item, change, error, readOnly, image}) {
    const inputRef = useRef(null);
    const [libraryAnchor, setLibraryAnchor] = useState(null);

    const takePicture = (picture, name) => {
        const {above, below} = iconParts(item.structure);
        change({structure: iconWithTexts(picture, above, below), pictureError: null,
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
        <Box sx={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2}}>
            <Box sx={{width: 120, height: 120, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                border: '1px dashed', borderColor: 'text.disabled', borderRadius: 1}}>
                {image(item, 96)}
            </Box>
            {!readOnly && <Box sx={{display: 'flex', gap: 1, flexWrap: 'wrap', justifyContent: 'flex-end'}}>
                <Button size="small" variant="outlined" startIcon={<UploadFile/>} onClick={() => inputRef.current.click()}>
                    From file
                </Button>
                <Button size="small" variant="outlined" startIcon={<CollectionsBookmark/>}
                        onClick={event => setLibraryAnchor(event.currentTarget)}>
                    From library
                </Button>
            </Box>}
        </Box>
        {(item.pictureError ?? error) != null && <FormHelperText error>{item.pictureError ?? error}</FormHelperText>}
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

// a text above or below the picture, written into the markup of the icon
const textField = (title, part) => ({
    title, field: part, help: `Up to ${ICON_TEXT_MAX} characters, e.g. DOP. Written into the SVG of the icon.`,
    edit: ({item, change, readOnly}) => {
        const parts = iconParts(item.structure);
        return <TextField fullWidth size="small" variant="outlined" value={parts[part]} disabled={!readOnly && toSvgElement(item.structure) == null}
                          InputProps={{readOnly}} inputProps={{maxLength: ICON_TEXT_MAX, 'aria-label': title}}
                          placeholder={readOnly ? '–' : 'None'}
                          onChange={event => change({structure: iconWithTexts(parts.picture,
                              part === 'above' ? event.target.value : parts.above,
                              part === 'below' ? event.target.value : parts.below)})}/>;
    }
});

export default function SvgTab() {

    const theme = useTheme();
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
        {title: 'Image', field: 'structure', edit: props => <PictureControl {...props} image={image}/>},
        textField('Text above', 'above'),
        textField('Text below', 'below'),
        {title: 'Name', field: 'name', required: true, min: 3, max: 200}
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
                    render: props => <DetailFields fields={details} {...props}/>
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
