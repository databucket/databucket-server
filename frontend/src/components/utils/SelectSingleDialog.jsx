import React, {useState} from 'react';
import {
    Box,
    Button,
    Dialog,
    DialogContent as MuiDialogContent,
    DialogTitle as MuiDialogTitle,
    IconButton,
    styled,
    Tooltip,
    Typography
} from '@mui/material';
import {Close as CloseIcon, MoreHoriz} from '@mui/icons-material';
import PropTypes from 'prop-types';
import SelectGrid from "./SelectGrid";

const PREFIX = 'SelectSingleDialog';

const classes = {
    root: `${PREFIX}-root`,
    bar: `${PREFIX}-bar`,
    closeButton: `${PREFIX}-closeButton`
};

const Root = styled('div')((
    {
        theme
    }
) => ({
    [`& .${classes.root}`]: {
        margin: 0,
        padding: theme.spacing(0),
    },

    [`& .${classes.bar}`]: {
        margin: 5,
        padding: theme.spacing(0),
    },

    [`& .${classes.closeButton}`]: {
        position: 'absolute',
        right: theme.spacing(1),
        top: theme.spacing(1),
        color: theme.palette.grey[500],
    }
}));

const DialogTitle = (props) => {
    const { children, onClose, ...other } = props;
    return (
        <MuiDialogTitle disableTypography className={classes.bar} sx={{py: 0.5}} {...other}>
            <Box display="flex" justifyContent="space-between" alignItems="center">
                <Typography variant="h6">{children}</Typography>
                {onClose && (
                    <IconButton
                        aria-label="close"
                        className={classes.closeButton}
                        onClick={onClose}
                        size="large"
                    >
                        <CloseIcon />
                    </IconButton>
                )}
            </Box>
        </MuiDialogTitle>
    );
};

const DialogContent = styled(MuiDialogContent)({
    padding: 0,
});

SelectSingleDialog.propTypes = {
    columns: PropTypes.array.isRequired,
    data: PropTypes.array.isRequired,
    id: PropTypes.number.isRequired,
    tooltipTitle: PropTypes.string.isRequired,
    dialogTitle: PropTypes.string.isRequired,
    tableTitle: PropTypes.string.isRequired,
    maxWidth: PropTypes.string.isRequired,
    onChange: PropTypes.func.isRequired
}

export default function SelectSingleDialog(props) {

    const [open, setOpen] = useState(false);
    // the list as it is now: it may be loaded only after the row is edited or the dialog opened
    const data = props.data;

    const handleClickOpen = () => {
        setOpen(true);
    };

    const handleSave = () => {
        setOpen(false);
    }

    const getSelectionName = () => {
        if (props.id > 0) {
            return data.find(item => item.id === props.id)?.name ?? '';
        } else {
            return '';
        }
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
                    {getSelectionName()}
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
                <DialogContent
                    dividers
                    classes={{
                        root: classes.root
                    }}>
                    <SelectGrid
                        title={props.tableTitle != null ? props.tableTitle : '-'}
                        columns={props.columns}
                        data={data}
                        selectedIds={[props.id]}
                        onSelect={([id], checked) => props.onChange(checked ? id : -1)}
                    />
                </DialogContent>
            </Dialog>
        </Root>
    );
}
