import React, {useState} from 'react';
import {Checkbox, Divider, ListItemIcon, ListItemText, Menu, MenuItem} from '@mui/material';
import DragIndicator from '@mui/icons-material/DragIndicator';
import SettingsBackupRestore from '@mui/icons-material/SettingsBackupRestore';
import {useCheckColor} from '../utils/SettingsGrid';

/**
 * The menu "Add or remove columns" of the bucket table: a click shows or hides a column, dragging it onto another one
 * (or Alt with an arrow key) moves it there.
 * columns: [{field, title, shown}] in their order; onMove(field, position); onReset: null = nothing to reset.
 */
export default function ColumnsMenu({anchorEl, onClose, columns, onToggle, onMove, onReset}) {
    const checkboxColor = useCheckColor();
    // the dragged column and the one under the mouse, by their positions
    const [drag, setDrag] = useState(null);

    const onDragStart = (event, from) => {
        event.dataTransfer.effectAllowed = 'move';
        // Firefox starts a drag only with some data set
        event.dataTransfer.setData('text/plain', columns[from].title);
        setDrag({from, to: from});
    };
    const onDragOver = (event, to) => {
        if (drag == null)
            return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (to !== drag.to)
            setDrag({...drag, to});
    };
    const onDrop = event => {
        event.preventDefault();
        if (drag != null && drag.to !== drag.from)
            onMove(columns[drag.from].field, drag.to);
        setDrag(null);
    };
    const onKeyDown = (event, position) => {
        const to = event.key === 'ArrowUp' ? position - 1 : event.key === 'ArrowDown' ? position + 1 : null;
        if (!event.altKey || to == null)
            return;
        // not the next item of the menu
        event.preventDefault();
        event.stopPropagation();
        if (to >= 0 && to < columns.length)
            onMove(columns[position].field, to);
    };

    // a line where the dragged column would go
    const dropLine = position => drag == null || drag.to !== position || drag.from === position ? undefined
        : `inset 0 ${drag.from > position ? 2 : -2}px 0 currentColor`;

    return (
        <Menu anchorEl={anchorEl} open={anchorEl != null} onClose={onClose}>
            <MenuItem disabled style={{opacity: 1, fontWeight: 600, fontSize: 12}}>Add or remove columns</MenuItem>
            {columns.map(({field, title, shown}, position) =>
                <MenuItem key={field} dense draggable title="Drag to change the order"
                          onClick={() => onToggle(field)}
                          onDragStart={event => onDragStart(event, position)}
                          onDragOver={event => onDragOver(event, position)}
                          onDrop={onDrop}
                          onDragEnd={() => setDrag(null)}
                          onKeyDown={event => onKeyDown(event, position)}
                          sx={{pr: 1, opacity: drag?.from === position ? 0.5 : undefined, boxShadow: dropLine(position)}}>
                    <Checkbox size="small" color={checkboxColor} checked={shown} tabIndex={-1} sx={{p: 0.5, mr: 1}}/>
                    <ListItemText primary={title} sx={{mr: 2}}/>
                    <DragIndicator fontSize="small" sx={{color: 'text.disabled', cursor: 'grab'}}/>
                </MenuItem>)}
            <Divider/>
            <MenuItem disabled={onReset == null} onClick={onReset}>
                <ListItemIcon><SettingsBackupRestore fontSize="small"/></ListItemIcon>
                Reset columns
            </MenuItem>
        </Menu>
    );
}
