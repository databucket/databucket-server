import React, {useContext} from 'react';
import PropTypes from "prop-types";
import {
    Divider,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem
} from "@mui/material";
import ShowGroupsIcon from "@mui/icons-material/ArrowDropDownCircleOutlined";
import AccessContext from "../../context/access/AccessContext";
import {TABLE_TOOLBAR_HEIGHT} from "../../utils/TableHelper";

GroupMenuSelector.propTypes = {
    open: PropTypes.bool.isRequired // is the left list of buckets open?
}

export default function GroupMenuSelector(props) {

    const [anchorEl, setAnchorEl] = React.useState(null);
    const accessContext = useContext(AccessContext);
    const {groups, activeGroup, setActiveGroup} = accessContext;

    const handleClick = (event) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handleSelected = (group) => {
        setActiveGroup(group);
        handleClose();
    }

    const getSelectedName = () => {
        if (groups != null && groups.length > 0) {
            if (props.open && activeGroup.name != null) {
                return activeGroup.name.length > 17
                    ? activeGroup.name.substring(0, 15) + "..."
                    : activeGroup.name;
            } else {
                return activeGroup.shortName;
            }
        }
    }

    const getItemName = (name, shortName) => {
        if (name != null) {
            return `${shortName} - ${name}`;
        } else {
            return shortName;
        }
    }

    if (groups != null && groups.length > 0) {
        return (
            <div style={{flexShrink: 0}}>
                {/* with the lines above and below as high as the bar over the table: the lower one meets the top of the table */}
                <List disablePadding sx={{height: TABLE_TOOLBAR_HEIGHT - 2}}>
                    <ListItemButton key={'key'} aria-controls="groups-menu" sx={{height: '100%'}}
                                    aria-haspopup="true" onClick={handleClick}>
                        {props.open === true ? (
                            <ListItemIcon><ShowGroupsIcon/></ListItemIcon>) : (
                            <div/>)}
                        <ListItemText primary={getSelectedName()}/>
                    </ListItemButton>
                </List>
                <Divider/>
                <Menu
                    id="groups-menu"
                    anchorEl={anchorEl}
                    keepMounted
                    open={Boolean(anchorEl)}
                    onClose={handleClose}
                    PaperProps={{style: {minWidth: 100}}}
                >
                    {groups.sort((a, b) => {
                        return a.shortName > b.shortName ? 1 : -1
                    }).map((group) => (
                        <MenuItem
                            key={group.id}
                            selected={group.id === activeGroup.id}
                            onClick={() => handleSelected(group)}
                        >
                            {getItemName(group.name, group.shortName)}
                        </MenuItem>
                    ))}
                </Menu>
            </div>
        );
    } else {
        return (<div/>);
    }
}
