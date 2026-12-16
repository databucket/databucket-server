import React, {useContext, useEffect, useState} from 'react';
import Tooltip from "@mui/material/Tooltip";
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import AccessContext from "../../context/access/AccessContext";
import StyledIcon from "../utils/StyledIcon";
import {useTheme} from "@mui/material";
import {getButtonColor} from "../../utils/TableHelper";

export default function BucketListSelector(props) {

    const theme = useTheme();
    const accessContext = useContext(AccessContext);
    const {groups, buckets, activeGroup, activeBucket, addTab} = accessContext;
    const [filteredBuckets, setFilteredBuckets] = useState([]);

    useEffect(() => {
        if (buckets != null) {
            if (groups != null && groups.length > 0) {
                let fBuckets = [];
                if (activeGroup.bucketsIds != null) {
                    activeGroup.bucketsIds.forEach(id => {
                        fBuckets = [...fBuckets,
                            buckets.find(bucket => bucket.id === id)];
                    });
                }
                setFilteredBuckets(fBuckets);
            } else {
                setFilteredBuckets(buckets);
            }
        } else {
            setFilteredBuckets([]);
        }

    }, [groups, buckets, activeGroup]);

    const onClick = (bucket) => {
        addTab(bucket);
    }

    const getBucketVisibleName = (name) => {
        return name.length > 23 ? name.substring(0, 22) + "..." : name;
    }

    const getTooltipName = (name, visibleName) => {
        if (visibleName.endsWith("...") || !props.open) {
            return <h2>{name}</h2>;
        } else {
            return "";
        }
    }
    return (
        <List>
            {filteredBuckets
                .sort((a, b) => {
                    return a.name > b.name ? 1 : -1
                })
                .map((bucket) => (
                    <div key={bucket.name}>
                        <Tooltip placement="right"
                                 title={getTooltipName(bucket.name, getBucketVisibleName(bucket.name))}>
                            <ListItem disablePadding>
                                <ListItemButton
                                    selected={activeBucket != null ? bucket.id
                                        === activeBucket.id : false}
                                    key={bucket.name}
                                    onClick={() => onClick(bucket)}
                                >
                                    {/* as the other icons of the panel (the default is white in the dark theme) */}
                                    <ListItemIcon sx={{color: getButtonColor(theme)}}>
                                        <StyledIcon
                                            iconName={bucket.iconName}
                                            iconColor={bucket.iconColor}
                                            iconSvg={bucket.iconSvg}
                                        />
                                    </ListItemIcon>
                                    <ListItemText
                                        primary={getBucketVisibleName(bucket.name)}/>
                                </ListItemButton>
                            </ListItem>
                        </Tooltip>
                    </div>
                ))}
        </List>
    );
}
