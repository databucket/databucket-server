import React, {useContext, useEffect, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import PropTypes from 'prop-types';
import {
    Box,
    Button,
    ButtonBase,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    Link,
    TextField,
    Tooltip,
    Typography,
    useTheme
} from '@mui/material';
import {ArrowDropDown, Colorize, FormatColorReset} from '@mui/icons-material';
import {matchIsValidColor, MuiColorInput} from 'mui-color-input';
import {iconsNames} from "../utils/AvailableIcons";
import StyledIcon from "../utils/StyledIcon";
import StyledIconButton from "../utils/StyledIconButton";
import IconPreviews from "../utils/IconPreviews";
import {getButtonColor} from "../../utils/TableHelper";
import SvgContext from "../../context/svgs/SvgContext";
import {parseCustomSvg} from "../utils/SvgHelper";

// seen on the light and the dark background and on the bar
const COLORS = [
    ['Red', '#e53935'], ['Pink', '#d81b60'], ['Purple', '#8e24aa'], ['Deep purple', '#5e35b1'],
    ['Indigo', '#3949ab'], ['Blue', '#1e88e5'], ['Cyan', '#00acc1'], ['Teal', '#00897b'],
    ['Green', '#43a047'], ['Light green', '#7cb342'], ['Yellow', '#fdd835'], ['Orange', '#fb8c00'],
    ['Deep orange', '#f4511e'], ['Brown', '#6d4c41'], ['Grey', '#757575'], ['Blue grey', '#546e7a']
];

const isOfPalette = color => COLORS.some(([, value]) => value === color?.toLowerCase());

const ColorButton = ({label, chosen, color, onClick, children}) => (
    <Tooltip title={label}>
        <ButtonBase aria-label={label} aria-pressed={chosen} onClick={onClick}
                    sx={{width: 26, height: 26, borderRadius: '50%', backgroundColor: color, color: 'text.primary',
                        ...(color == null && {border: 1, borderColor: 'text.primary'}),
                        outline: chosen ? '2px solid' : 'none', outlineColor: theme => theme.palette.secondary.main, outlineOffset: '2px',
                        '&.Mui-focusVisible': {boxShadow: theme => `0 0 0 5px ${theme.palette.action.focus}`},
                        '& svg': {fontSize: 16}}}>
            {children}
        </ButtonBase>
    </Tooltip>
);

const IconChoice = ({label, chosen, onClick, children}) => (
    <Tooltip title={label}>
        <IconButton onClick={onClick} color="inherit" size="large" aria-pressed={chosen}
                    sx={{borderRadius: 1, ...(chosen && {boxShadow: theme => `inset 0 0 0 2px ${theme.palette.secondary.main}`})}}>
            {children}
        </IconButton>
    </Tooltip>
);

const Section = ({title, action, children}) => (
    <Box component="section" aria-label={title} sx={{mb: 2}}>
        <Box sx={{display: 'flex', alignItems: 'center', gap: 2, minHeight: 40, mb: 0.5}}>
            <Typography variant="overline" component="h3" color="text.secondary" sx={{lineHeight: 2}}>{title}</Typography>
            {action}
        </Box>
        {children}
    </Box>
);

/** The icon and its color are a draft until Save; Cancel, Escape or a click beside the dialog leave the icon as it was. */
function IconDialog({icon, onCancel, onSave}) {

    const theme = useTheme();
    const [draft, setDraft] = useState({name: icon.name, color: icon.color ?? null, svg: icon.svg ?? null});
    const {svgs, fetchSvgs} = useContext(SvgContext);
    // the name of a Material icon that is not in the list, as it is typed
    const [otherName, setOtherName] = useState(icon.svg == null && !iconsNames.includes(icon.name) ? icon.name ?? '' : '');
    // the text of a color not in the palette as it is typed (maybe not a color yet); null: one of the palette is chosen
    const [customColor, setCustomColor] = useState(draft.color != null && !isOfPalette(draft.color) ? draft.color : null);
    const customColorRef = useRef();
    const typedColorRef = useRef(null);

    useEffect(() => {
        if (svgs == null)
            fetchSvgs();
    }, [svgs]);

    const chooseIcon = (name, svg) => {
        setOtherName('');
        setDraft({...draft, name, svg});
    };

    const typeName = event => {
        const name = event.target.value;
        setOtherName(name);
        setDraft({...draft, name: name.trim(), svg: null});
    };

    const chooseColor = color => {
        setCustomColor(null);
        setDraft({...draft, color});
    };

    // shows the field of the color and opens its picker
    const openCustomColor = () => {
        if (customColor == null)
            flushSync(() => setCustomColor(draft.color ?? getButtonColor(theme)));
        customColorRef.current?.querySelector('button')?.click();
    };

    // the component gives black for a code not finished yet: what is typed is taken from the field itself (typedColorRef, set
    // just before); leaving the field with such a code brings back the last color (fallbackValue)
    const changeCustomColor = (value, {hex}) => {
        const text = typedColorRef.current ?? value;
        typedColorRef.current = null;
        setCustomColor(text);
        if (matchIsValidColor(text) && hex)
            setDraft({...draft, color: hex});
    };

    const validColor = customColor == null || matchIsValidColor(customColor);

    return (
        <Dialog open onClose={onCancel} maxWidth="md" fullWidth aria-labelledby="icon-dialog-title">
            <DialogTitle id="icon-dialog-title">Icon</DialogTitle>
            <DialogContent dividers sx={{pt: 1}}>
                <Section title="Color">
                    <Box sx={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, minHeight: 40, px: 0.5}}>
                        <ColorButton label="Color of the theme" chosen={customColor == null && draft.color == null}
                                     onClick={() => chooseColor(null)}><FormatColorReset/></ColorButton>
                        {COLORS.map(([label, color]) =>
                            <ColorButton key={color} label={label} color={color} onClick={() => chooseColor(color)}
                                         chosen={customColor == null && draft.color?.toLowerCase() === color}/>)}
                        <ColorButton label="Other color" chosen={customColor != null} onClick={openCustomColor}><Colorize/></ColorButton>
                        {customColor != null &&
                            <MuiColorInput ref={customColorRef} size="small" format="hex" isAlphaHidden value={customColor}
                                           fallbackValue={draft.color ?? getButtonColor(theme)}
                                           onInputCapture={event => {
                                               if (event.target.type === 'text')
                                                   typedColorRef.current = event.target.value;
                                           }}
                                           onChange={changeCustomColor} error={!validColor}
                                           inputProps={{'aria-label': 'Color code'}} sx={{width: 150}}/>}
                    </Box>
                </Section>
                {svgs?.length > 0 &&
                    <Section title="Project icons">
                        {svgs.map(({id, name, structure}) =>
                            <IconChoice key={id} label={name} chosen={draft.svg != null && draft.name === name}
                                        onClick={() => chooseIcon(name, structure)}>
                                {parseCustomSvg(structure, getButtonColor(theme))}
                            </IconChoice>)}
                    </Section>}
                <Section title="Material icons" action={<>
                    <Link target="_blank" rel="noopener noreferrer" color="secondary" variant="body2"
                          href="https://fonts.google.com/icons?selected=Material+Icons">More icons...</Link>
                    <TextField size="small" placeholder="Other icon name" value={otherName} onChange={typeName}
                               inputProps={{'aria-label': 'Other icon name'}} sx={{ml: 'auto', width: 200}}/>
                </>}>
                    {iconsNames.map(name =>
                        <IconChoice key={name} label={name} chosen={draft.svg == null && draft.name === name}
                                    onClick={() => chooseIcon(name, null)}>
                            <span className="material-icons">{name}</span>
                        </IconChoice>)}
                </Section>
            </DialogContent>
            <DialogActions sx={{px: 2, py: 1}}>
                <IconPreviews {...draft} sx={{mr: 'auto'}}/>
                <Button onClick={onCancel}>Cancel</Button>
                <Button onClick={() => onSave(draft)} variant="contained" disabled={!draft.name || !validColor}>Save</Button>
            </DialogActions>
        </Dialog>
    );
}

IconDialog.propTypes = {
    icon: PropTypes.object.isRequired,
    onCancel: PropTypes.func.isRequired,
    onSave: PropTypes.func.isRequired
};

SelectIconDialog.propTypes = {
    icon: PropTypes.object.isRequired,
    onChange: PropTypes.func,
    // the icon is only shown, in the same place
    readOnly: PropTypes.bool,
    // in an edited row of a list: without the frame, as the other fields there
    inRow: PropTypes.bool
};

export default function SelectIconDialog(props) {
    const theme = useTheme();
    const {icon, onChange} = props;
    const [open, setOpen] = React.useState(false);
    const [selectedIcon, setSelectedIcon] = React.useState({name: icon.name, color: icon.color, svg: icon.svg});

    function handleClickOpen() {
        setOpen(true);
    }

    if (props.readOnly)
        return <StyledIconButton
            component="span"
            tabIndex={-1}
            style={{pointerEvents: 'none'}}
            iconName={icon.name}
            iconColor={icon.color != null ? icon.color : getButtonColor(theme)}
            iconSvg={icon.svg}/>;

    const handleSave = newIcon => {
        setOpen(false);
        setSelectedIcon(newIcon);
        onChange(newIcon);
    };

    return (
        <>
            <Tooltip title={'Change icon'}>
                {/* framed, with an arrow, as a field with a choice: it can be changed; the icon stays where it is when only shown */}
                <ButtonBase onClick={handleClickOpen}
                            sx={props.inRow ? {height: 34, borderRadius: 1, '&.Mui-focusVisible, &:hover': {backgroundColor: 'action.hover'}} : {
                                height: 40, my: 0.5, pl: '11px', pr: 0.5, border: 1, borderRadius: 1,
                                borderColor: theme.palette.mode === 'light' ? 'rgba(0, 0, 0, 0.23)' : 'rgba(255, 255, 255, 0.23)',
                                '&:hover': {borderColor: 'text.primary'},
                                '&.Mui-focusVisible': {borderColor: 'secondary.main', boxShadow: `inset 0 0 0 1px ${theme.palette.secondary.main}`}}}>
                    <StyledIcon
                        iconName={selectedIcon.name}
                        iconColor={selectedIcon.color != null ? selectedIcon.color : getButtonColor(theme)}
                        iconSvg={selectedIcon.svg}
                        sx={{mr: 1}}/>
                    <ArrowDropDown sx={{color: 'action.active'}}/>
                </ButtonBase>
            </Tooltip>
            {open && <IconDialog icon={selectedIcon} onCancel={() => setOpen(false)} onSave={handleSave}/>}
        </>
    );
}
