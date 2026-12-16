import React, {useState} from 'react';
import {
    Button,
    Dialog,
    DialogContent as MuiDialogContent,
    DialogTitle as MuiDialogTitle,
    IconButton,
    styled,
    Tooltip
} from '@mui/material';
import {Close as CloseIcon, MoreHoriz} from '@mui/icons-material';
import PropTypes from 'prop-types';
import SelectGrid from "./SelectGrid";

const PREFIX = 'SelectMultiDialog';

const classes = {
    closeButton: `${PREFIX}-closeButton`
};

const Root = styled('div')(({theme}) => ({
    padding: theme.spacing(0),
    margin: 0
}));
const StyledDialogTitle = styled(MuiDialogTitle)(({theme}) => ({
    margin: 0,
    padding: theme.spacing(1.5, 2),

    [`& .${classes.closeButton}`]: {
        position: 'absolute',
        right: theme.spacing(1),
        top: theme.spacing(0.5),
        color: theme.palette.grey[500],
    }
}));

const DialogTitle = ((props) => {
    const {children, onClose, ...other} = props;
    return (
        <StyledDialogTitle disableTypography {...other}>
            {children}
            {onClose ? (
                <IconButton
                    aria-label="close"
                    className={classes.closeButton}
                    onClick={onClose}
                    size="large">
                    <CloseIcon/>
                </IconButton>
            ) : null}
        </StyledDialogTitle>
    );
});

const DialogContent = styled(MuiDialogContent)(({ theme }) => ({
    padding: 0,
    '&:first-of-type': {
        paddingTop: 0, // Padding for the first child
    },
}));

SelectMultiDialog.propTypes = {
    columns: PropTypes.array.isRequired,
    data: PropTypes.array.isRequired,
    ids: PropTypes.arrayOf(PropTypes.number).isRequired,
    tooltipTitle: PropTypes.string.isRequired,
    dialogTitle: PropTypes.string.isRequired,
    tableTitle: PropTypes.string.isRequired,
    maxWidth: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired
}

export default function SelectMultiDialog(props) {

    const [open, setOpen] = useState(false);
    // the ids ticked in the open dialog. The list may be loaded only after it was opened: its items appear, the ids stay
    const [chosen, setChosen] = useState([]);

    // what is assigned and in the list
    const ids = new Set(open ? chosen : props.ids);
    const selection = props.data.filter(item => ids.has(item.id)).map(item => item.id);

    const handleClickOpen = () => {
        setChosen(props.ids);
        setOpen(true);
    };

    const handleSelect = (changed, checked) => setChosen(current => {
        const next = new Set(current);
        changed.forEach(id => checked ? next.add(id) : next.delete(id));
        return [...next];
    });

    const handleSave = () => {
        // closed before the list was loaded: nothing could be chosen, what was assigned stays
        if (props.data.length > 0)
            props.onChange(selection);
        setOpen(false);
    }

    return (
        <Root>
            <Tooltip title={props.tooltipTitle}>
                <Button
                    endIcon={<MoreHoriz/>}
                    onClick={handleClickOpen}
                    style={{textTransform: 'none'}}
                    color={'inherit'}
                >
                    {`${selection.length}`}
                </Button>
            </Tooltip>
            <Dialog
                onClose={handleSave}
                aria-labelledby="customized-dialog-title"
                open={open}
                fullWidth={true}
                maxWidth={props.maxWidth}
            >
                <DialogTitle id="customized-dialog-title" onClose={handleSave}>
                    {props.dialogTitle}
                </DialogTitle>
                <DialogContent dividers>
                    <SelectGrid
                        title={props.tableTitle != null ? props.tableTitle : '-'}
                        columns={props.columns}
                        data={props.data}
                        selectedIds={chosen}
                        multiple
                        onSelect={handleSelect}
                    />
                </DialogContent>
            </Dialog>
        </Root>
    );
}
