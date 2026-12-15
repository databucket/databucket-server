import React, {createRef, useState} from 'react';
import {
    Box,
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
import {
    Close as CloseIcon,
    MoreHoriz,
    RadioButtonChecked as RadioChecked,
    RadioButtonUnchecked as RadioUnchecked
} from '@mui/icons-material';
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
import PropTypes from 'prop-types';
import TableContainer from "./TableContainer";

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
        <MuiDialogTitle disableTypography className={classes.bar} {...other}>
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

    const theme = useTheme();
    const [open, setOpen] = useState(false);
    // the list as it is now: it may be loaded only after the row is edited or the dialog opened
    const data = props.data;
    const tableRef = createRef();
    const [pageSize, setPageSize] = useState(getLastPageSizeOnDialog);

    const handleClickOpen = () => {
        setOpen(true);
    };

    const handleSave = () => {
        setOpen(false);
    }

    const onChangeRowsPerPage = (pageSize) => {
        setPageSize(pageSize);
        setLastPageSizeOnDialog(pageSize);
    }

    const getSelectionName = () => {
        if (props.id > 0) {
            return data.find(item => item.id === props.id)?.name ?? '';
        } else {
            return '';
        }
    }

    const getColumnSelection = () => {
        return {
            title: '',
            field: '',
            type: 'numeric',
            editable: 'never',
            filtering: false,
            cellStyle: {width: '1%'},
            render: rowData => (rowData['id'] === props.id ? <RadioChecked
                    color={'secondary'} fontSize={'small'}/> :
                <RadioUnchecked fontSize={'small'}/>)
        };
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
                    <MaterialTable
                        title={props.tableTitle != null ? props.tableTitle
                            : '-'}
                        tableRef={tableRef}
                        columns={[getColumnSelection(), ...props.columns]}
                        data={data}
                        onRowsPerPageChange={onChangeRowsPerPage}
                        onRowClick={(event, rowData) => props.onChange(
                            rowData.id !== props.id ? rowData.id : -1)}
                        options={{
                            paging: true,
                            pageSize: pageSize,
                            paginationType: 'stepped',
                            pageSizeOptions: getPageSizeOptionsOnDialog(),
                            actionsColumnIndex: -1,
                            maxColumnSort: 0,
                            selection: false,
                            filtering: false,
                            padding: 'dense',
                            headerStyle: {
                                backgroundColor: getTableHeaderBackgroundColor(
                                    theme)
                            },
                            maxBodyHeight: getDialogTableHeight(30),
                            minBodyHeight: getDialogTableHeight(30),
                            rowStyle: rowData => ({
                                backgroundColor: getTableRowBackgroundColor(
                                    rowData, theme)
                            })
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
