import React, {useState} from 'react';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent as MuiDialogContent,
    DialogTitle as MuiDialogTitle,
    IconButton,
    Menu,
    MenuItem,
    styled,
    Tooltip,
    Typography
} from '@mui/material';
import {
    Close as CloseIcon,
    MoreHoriz,
    UnfoldMore
} from '@mui/icons-material';
import {getDialogTableHeight, movedRow, removeRow, replaceRow, sortedRows} from "../../utils/MaterialTableHelper";
import PropTypes from 'prop-types';
import EditIconDialog from "./SelectIconDialog";
import {MessageBox} from "../utils/MessageBox";
import StyledIcon from "../utils/StyledIcon";
import ListGrid from "../utils/ListGrid";

const PREFIX = 'EditEnumDialog';

const classes = {
    closeButton: `${PREFIX}-closeButton`
};

const Root = styled('div')(({theme}) => ({
    margin: 0,
    padding: theme.spacing(2)
}));

const DialogTitle = ((props) => {
    const {children, onClose, ...other} = props;
    return (
        <MuiDialogTitle {...other}>
            {children}
            {onClose ? (
                <IconButton
                    aria-label="close"
                    sx={{
                        position: 'absolute',
                        right: 8,
                        top: 8,
                        color: (theme) => theme.palette.grey[500],
                    }}
                    onClick={onClose}
                    size="large">
                    <CloseIcon/>
                </IconButton>
            ) : null}
        </MuiDialogTitle>
    );
});

const DialogContent = styled(MuiDialogContent)({
    padding: 0,
});


const NO_ICON = {name: "help", color: null, svg: null};

const EditComponent = props => <EditIconDialog icon={props.value ?? NO_ICON}
                                               onChange={props.onChange}/>

EditEnumDialog.propTypes = {
    name: PropTypes.string.isRequired,
    iconsEnabled: PropTypes.bool.isRequired,
    items: PropTypes.array.isRequired,
    onChange: PropTypes.func.isRequired
}

export default function EditEnumDialog(props) {

    const [messageBox, setMessageBox] = useState(
        {open: false, severity: 'error', title: '', message: ''});
    const [open, setOpen] = useState(false);
    const [data, setData] = useState(props.items != null ? props.items : []);
    // the Sort menu: sorts the items for good (the order of the list in the data)
    const [sortMenuAnchor, setSortMenuAnchor] = useState(null);

    const sortItems = (field, descending) => {
        setData(sortedRows(data, field, descending));
        setSortMenuAnchor(null);
    }

    const getColumns = () => {
        let columnsArray = [];
        columnsArray.push({title: 'Value', field: 'value'});
        columnsArray.push({title: 'Text', field: 'text'});
        if (props.iconsEnabled) {
            columnsArray.push({
                title: 'Icon',
                field: 'icon',
                searchable: false,
                width: 100,
                initialEditValue: NO_ICON,
                // an item added before the icons were turned on has none yet
                render: rowData => rowData.icon != null &&
                    <StyledIcon iconName={rowData.icon.name}
                                iconColor={rowData.icon.color}
                                iconSvg={rowData.icon.svg}/>,
                editComponent: EditComponent
            });
        }
        return columnsArray;
    }

    const handleClickOpen = () => {
        setOpen(true);
    };

    const handleSave = () => {
        props.onChange(
            data.map(({value, text, icon}) => ({value, text, icon})));
        setOpen(false);
    }

    const isValid = (dataItem) => {
        let message = '';
        if (dataItem.value == null || dataItem.value.length === 0) {
            message = "The value must not be empty"
        } else if (dataItem.text == null || dataItem.text.length === 0) {
            message = "The text must not be empty"
        }

        if (message.length > 0) {
            setMessageBox({
                open: true,
                severity: 'error',
                title: 'Error',
                message: message
            });
        }

        return message.length === 0;
    }

    return (
        <Root>
            <Tooltip title='Define items'>
                <Button
                    endIcon={<MoreHoriz/>}
                    onClick={handleClickOpen}
                    color={'inherit'}
                >
                    {`${data.length}`}
                </Button>
            </Tooltip>
            <Dialog
                onClose={handleSave}
                aria-labelledby="customized-dialog-title"
                open={open}
                fullWidth={true}
                maxWidth='md' //'xs' | 'sm' | 'md' | 'lg' | 'xl' | false
            >
                <DialogTitle id="customized-dialog-title" onClose={handleSave}>
                    {`Enum: ${props.name}`}
                </DialogTitle>
                <DialogContent
                    dividers
                    classes={{
                        root: classes.root
                    }}>
                    <ListGrid
                        title={`Value list`}
                        // the rows and the toolbar
                        height={`calc(${getDialogTableHeight(30)} + 64px)`}
                        onMoveRow={(from, to) => setData(movedRow(data, from, to))}
                        columns={getColumns()}
                        data={data}
                        editable={{
                            onRowAdd: newData =>
                                new Promise((resolve, reject) => {
                                    if (isValid(newData)) {
                                        setData([...data, newData]);
                                        resolve();
                                    } else {
                                        reject();
                                    }
                                }),
                            onRowUpdate: (newData, oldData, index) =>
                                new Promise((resolve, reject) => {
                                    if (isValid(newData)) {
                                        setData(replaceRow(data, index, newData));
                                        resolve();
                                    } else {
                                        reject();
                                    }
                                }),
                            onRowDelete: (oldData, index) =>
                                new Promise((resolve) => {
                                    setData(removeRow(data, index));
                                    resolve();
                                }),
                        }}
                        toolbarActions={[{
                            title: 'Sort items',
                            icon: UnfoldMore,
                            disabled: data.length < 2,
                            onClick: event => setSortMenuAnchor(event.currentTarget)
                        }]}
                    />
                    <Menu
                        anchorEl={sortMenuAnchor}
                        open={sortMenuAnchor != null}
                        onClose={() => setSortMenuAnchor(null)}
                    >
                        <MenuItem onClick={() => sortItems('value', false)}>Value: A → Z</MenuItem>
                        <MenuItem onClick={() => sortItems('value', true)}>Value: Z → A</MenuItem>
                        <MenuItem onClick={() => sortItems('text', false)}>Text: A → Z</MenuItem>
                        <MenuItem onClick={() => sortItems('text', true)}>Text: Z → A</MenuItem>
                    </Menu>
                </DialogContent>
                {/* the footer closes the list (no pagination any more); the height of the former pagination, which
                    getDialogTableHeight leaves for it */}
                <DialogActions sx={{minHeight: 52, justifyContent: 'flex-start', px: 2}}>
                    <Typography variant='body2' color='text.secondary'>
                        {data.length === 1 ? '1 item' : `${data.length} items`}
                    </Typography>
                </DialogActions>
            </Dialog>
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
        </Root>
    );
}
