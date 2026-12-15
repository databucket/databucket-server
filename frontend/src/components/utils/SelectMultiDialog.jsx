import React, {createRef, useEffect, useState} from 'react';
import {
    Button,
    Dialog,
    DialogContent as MuiDialogContent,
    DialogTitle as MuiDialogTitle,
    IconButton,
    styled,
    Tooltip,
    Typography,
    useTheme
} from '@mui/material';
import {Close as CloseIcon, MoreHoriz} from '@mui/icons-material';
import {
    getDialogTableHeight,
    getPageSizeOptionsOnDialog,
    getTableHeaderBackgroundColor,
    getTableRowBackgroundColor
} from "../../utils/MaterialTableHelper";
import MaterialTable from '@material-table/core';
import {
    getLastPageSizeOnDialog,
    setLastPageSizeOnDialog
} from "../../utils/ConfigurationStorage";
import {setSelectionItemsByIds} from "../../utils/JsonHelper";
import PropTypes from 'prop-types';
import TableContainer from "./TableContainer";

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
    padding: theme.spacing(2),

    [`& .${classes.closeButton}`]: {
        position: 'absolute',
        right: theme.spacing(1),
        top: theme.spacing(1),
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

    const theme = useTheme();
    const [open, setOpen] = useState(false);
    const [data, setData] = useState([]);
    const tableRef = createRef();
    const [pageSize, setPageSize] = useState(getLastPageSizeOnDialog);
    const [selection, setSelection] = useState([]);

    // Initialize/reset data and selection when dialog opens or when props change while closed
    useEffect(() => {
        if (!open) {
            const updatedData = setSelectionItemsByIds(props.data, props.ids);
            setData(updatedData);
            setSelection(updatedData.filter(p => p.tableData != null && p.tableData.checked === true));
        }
    }, [props.data, props.ids, open]);

    // the list may be loaded only after the dialog was opened: its items appear, what was chosen stays. By value: the
    // parent gives a new array at every render
    const itemsKey = props.data.map(item => item.id).join();
    useEffect(() => {
        if (open) {
            const ids = data.length > 0 ? selection.map(item => item.id) : props.ids;
            const updatedData = setSelectionItemsByIds(props.data, ids);
            setData(updatedData);
            setSelection(updatedData.filter(item => item.tableData?.checked === true));
        }
    }, [itemsKey]);

    const handleClickOpen = () => {
        // Refresh data when opening
        const updatedData = setSelectionItemsByIds(props.data, props.ids);
        setData(updatedData);
        setSelection(updatedData.filter(p => p.tableData != null && p.tableData.checked === true));
        setOpen(true);
    };

    const handleSave = () => {
        // closed before the list was loaded: nothing could be chosen, what was assigned stays
        if (data.length > 0)
            props.onChange(selection.map((item) => {
                return item.id
            }));
        setOpen(false);
    }

    const handleCancel = () => {
        setOpen(false);
    }

    const onChangeRowsPerPage = (pageSize) => {
        setPageSize(pageSize);
        setLastPageSizeOnDialog(pageSize);
    }

    const handleSelectionChange = (rows) => {
        setSelection(rows);

        // Update data to reflect checkbox changes immediately
        const selectedIds = rows.map(row => row.id);
        const updatedData = data.map(item => ({
            ...item,
            tableData: {
                ...item.tableData,
                checked: selectedIds.includes(item.id)
            }
        }));
        setData(updatedData);
    };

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
                    <MaterialTable
                        title={props.tableTitle != null ? props.tableTitle : '-'}
                        tableRef={tableRef}
                        columns={props.columns}
                        data={data}
                        onRowsPerPageChange={onChangeRowsPerPage}
                        onSelectionChange={handleSelectionChange}
                        options={{
                            paging: true,
                            pageSize: pageSize,
                            paginationType: 'stepped',
                            pageSizeOptions: getPageSizeOptionsOnDialog(),
                            actionsColumnIndex: -1,
                            maxColumnSort: 0,
                            selection: true,
                            filtering: false,
                            padding: 'dense',
                            headerStyle: {
                                position: 'sticky',
                                top: 0,
                                backgroundColor: getTableHeaderBackgroundColor(theme),
                                zIndex: 2
                            },
                            cellStyle: {whiteSpace: 'nowrap'},
                            maxBodyHeight: getDialogTableHeight(30),
                            minBodyHeight: getDialogTableHeight(30),
                            rowStyle: rowData => ({backgroundColor: getTableRowBackgroundColor(rowData, theme)})
                        }}
                        components={{
                            Container: TableContainer
                        }}
                    />
                </DialogContent>
            </Dialog>
        </Root>
    );
}
