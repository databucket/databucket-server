import React, {useState} from 'react';
import {Checkbox, Input, ListItemText, MenuItem, Select} from '@mui/material';
import {features} from "../utils/ViewFeatures";
import {useActionColor} from "../utils/SettingsGrid";

const MenuProps = {
    PaperProps: {
        style: {
            width: 240,
        },
    },
};

export default function SelectMultiViewFeaturesLookup(props) {
    const color = useActionColor();
    const [selectedFeatures, setSelectedFeatures] = useState(
        props.rowData['featuresIds'] != null ? props.rowData['featuresIds']
            : []);

    const handleChange = (event) => {
        setSelectedFeatures(event.target.value);
        props.onChange(event.target.value);
    };

    return (
        <div>
            <Select
                id="features-multiple-checkbox"
                multiple
                value={selectedFeatures}
                onChange={handleChange}
                input={<Input disableUnderline/>}
                renderValue={(selected) => `[${selected.length}]`}
                MenuProps={MenuProps}
            >
                {features.map((feature) => (
                    <MenuItem key={feature.id} value={feature.id}>
                        <Checkbox color={color} checked={selectedFeatures.indexOf(feature.id)
                            > -1}/>
                        <ListItemText primary={feature.name}/>
                    </MenuItem>
                ))}
            </Select>
        </div>
    );
}
