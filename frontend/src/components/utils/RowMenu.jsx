import React, {useRef, useState} from 'react';
import {Alert, Divider, ListItemIcon, Menu, MenuItem, Snackbar} from '@mui/material';
import ContentCopy from '@mui/icons-material/ContentCopy';
import {copyToClipboard} from '../../utils/MarkdownTable';

// The menu of the right mouse button on a row of a table (DataGrid): its actions, as next to the title, and copying the
// cell. The browser's menu stays in an edited cell and on selected text, to paste and copy.

/**
 * findTarget(id, field): what the menu is for (anything; null = the browser's menu), with the id of the row as text.
 * Returns {target, open, rowProps (for slotProps.row of the grid), menuProps (for RowMenu)}; the target stays while the
 * menu is closing.
 */
export const useRowMenu = findTarget => {
    const [menu, setMenu] = useState({open: false});
    const textSelected = useRef(false);

    // not of a dialog opened by a cell: its events come here too
    const isOfRow = event => event.currentTarget.contains(event.target);

    // text selected before the button went down (macOS selects the word under it)
    const onMouseDown = event => {
        const selected = window.getSelection();
        textSelected.current = isOfRow(event) && event.button === 2 && !selected.isCollapsed
            && selected.toString().trim() !== '' && selected.containsNode(event.currentTarget, true);
    };

    const onContextMenu = event => {
        const keepBrowserMenu = !isOfRow(event) || textSelected.current
            || event.target.closest('.MuiDataGrid-cell--editing') != null;
        textSelected.current = false;
        if (keepBrowserMenu)
            return;
        const target = findTarget(event.currentTarget.getAttribute('data-id'),
            event.target.closest('[data-field]')?.getAttribute('data-field'));
        if (target == null)
            return;
        event.preventDefault();
        setMenu({open: true, left: event.clientX, top: event.clientY, target});
    };

    return {
        target: menu.target,
        open: menu.open,
        rowProps: {onMouseDown, onContextMenu},
        menuProps: {...menu, onClose: () => setMenu(current => ({...current, open: false}))}
    };
};

/**
 * title: a line over the actions; actions: [{key, label, icon, color, disabled, onClick(event)}], one without onClick only
 * says something; copy: {title, text} of the clicked cell, or null; onMessage({severity, message}): shows the result of
 * copying (without it the menu shows it itself).
 */
export default function RowMenu({open, left, top, onClose, title, actions, copy, onMessage}) {
    const [message, setMessage] = useState(null);
    const show = onMessage ?? setMessage;

    const choose = action => {
        onClose();
        // an action may open something at its button: here at the place of the menu
        const place = {currentTarget: {getBoundingClientRect: () => ({left, right: left, top, bottom: top, width: 0, height: 0})}};
        // once it is closed: while open it keeps the focus, which copying without HTTPS and an edited row need
        setTimeout(() => action(place));
    };

    const copyCell = () => copyToClipboard(copy.text)
        .then(() => show({severity: 'success', message: `${copy.title} copied`}))
        .catch(error => show({severity: 'error', message: String(error)}));

    return (
        <>
            <Menu open={open} onClose={onClose} anchorReference="anchorPosition"
                  anchorPosition={left != null ? {left, top} : undefined}
                  // the right button outside closes it too, without the browser's menu
                  onContextMenu={event => {
                      event.preventDefault();
                      onClose();
                  }}>
                {title != null && <MenuItem disabled dense style={{opacity: 1, fontWeight: 600}}>{title}</MenuItem>}
                {actions.map(({key, label, icon: Icon, color, disabled, onClick}) =>
                    <MenuItem key={key} dense disabled={disabled === true || onClick == null} onClick={() => choose(onClick)}>
                        <ListItemIcon><Icon fontSize="small" color={color}/></ListItemIcon>
                        {label}
                    </MenuItem>)}
                {copy != null && actions.length > 0 && <Divider/>}
                {copy != null &&
                    <MenuItem dense disabled={copy.text === ''} onClick={() => choose(copyCell)}>
                        <ListItemIcon><ContentCopy fontSize="small"/></ListItemIcon>
                        {`Copy ${copy.title}`}
                    </MenuItem>}
            </Menu>
            <Snackbar key={message?.message} open={message != null} autoHideDuration={3000} onClose={() => setMessage(null)}
                      anchorOrigin={{vertical: 'bottom', horizontal: 'center'}}>
                {message != null ? <Alert severity={message.severity} elevation={6}>{message.message}</Alert> : <span/>}
            </Snackbar>
        </>
    );
}
