import React, {useContext, useRef} from "react";
import FileOpen from "@mui/icons-material/FileOpen";
import {Box, useTheme} from "@mui/material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getButtonColor, getPostOptions} from "../../utils/TableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SvgContext from "../../context/svgs/SvgContext";
import {parseCustomSvg, prepareSvgIcon} from "../utils/SvgHelper";
import MasterDetail from "../utils/MasterDetail";
import {detailsTab} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'structure'];

export default function SvgTab() {

    const theme = useTheme();
    const inputRef = useRef(null);
    const {svgs, fetchSvgs, editSvg, removeSvg} = useContext(SvgContext);
    useLoaded(svgs, fetchSvgs);

    const {save, remove, showMessage, messageBox} = useItemRequests({
        path: 'svg', fields: FIELDS, onEdited: editSvg, onRemoved: removeSvg
    });

    // any number of SVG files of any size; each becomes an icon named after its file
    const onFileInputChange = async (event) => {
        const files = [...event.target.files];
        // the same file can be chosen again
        event.target.value = '';

        const failed = [];
        let added = 0;
        for (const file of files) {
            try {
                const structure = prepareSvgIcon(await file.text());
                const name = file.name.replace(/\.svg$/i, '');
                await fetch(getBaseUrl('svg'), getPostOptions({name, structure})).then(handleErrors);
                added++;
            } catch (error) {
                failed.push(`${file.name}: ${typeof error === 'string' ? error : error.message}`);
            }
        }

        if (added > 0)
            fetchSvgs();
        if (failed.length > 0)
            showMessage(added > 0 ? 'warning' : 'error', added > 0 ? `${added} of ${files.length} icons added` : 'No icon added',
                failed.join('\n'));
    };

    const image = (svg, size) => (
        <Box component="span" sx={{display: 'inline-flex', verticalAlign: 'middle', '& svg': {width: size, height: size}}}>
            {parseCustomSvg(svg.structure, getButtonColor(theme))}
        </Box>
    );

    return (
        <>
            <MasterDetail
                title="Icons"
                help="Your own SVG icons, for buckets and the items of enums, next to the built-in Material icons."
                itemName="icon"
                tableKey={getProjectTableKey('settings-svg')}
                columns={[
                    {field: 'structure', sorting: false, searchable: false, width: 50, render: svg => image(svg, 24)},
                    {title: 'Name', field: 'name'}
                ]}
                data={svgs}
                fields={FIELDS}
                tabs={[detailsTab([
                    {title: 'Image', field: 'structure', editable: false, render: svg => image(svg, 96)},
                    {title: 'Name', field: 'name', required: true, min: 3, max: 200}
                ])]}
                toolbarActions={[{title: 'Load from file', icon: FileOpen, onClick: () => inputRef.current.click()}]}
                onRefresh={fetchSvgs}
                canAdd={false}
                onSave={save}
                onDelete={remove}
                deleteText={() => 'The objects that use it keep their copy.'}
            />
            {messageBox}
            <input
                ref={inputRef}
                accept="image/svg+xml,.svg"
                multiple
                type="file"
                onChange={onFileInputChange}
                id="icon-button-file"
                style={{display: 'none'}}
            />
        </>
    );
}
