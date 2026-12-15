import React, {useContext, useEffect, useMemo, useRef, useState} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import FileOpen from "@mui/icons-material/FileOpen";
import {IconButton, useTheme} from "@mui/material";
import {
    getButtonColor,
    getDeleteOptions,
    getPostOptions,
    getPutOptions
} from "../../utils/MaterialTableHelper";
import {handleErrors} from "../../utils/FetchHelper";
import {isItemChanged, validateItem} from "../../utils/JsonHelper";
import {MessageBox} from "../utils/MessageBox";
import {
    getColumnCreatedAt,
    getColumnCreatedBy,
    getColumnModifiedAt,
    getColumnModifiedBy,
    getColumnName
} from "../utils/StandardColumns";
import {getBaseUrl} from "../../utils/UrlBuilder";
import SvgContext from "../../context/svgs/SvgContext";
import {parseCustomSvg, prepareSvgIcon} from "../utils/SvgHelper";
import SettingsGrid from "../utils/SettingsGrid";

const NO_SVGS = [];

export default function SvgTab() {

    const theme = useTheme();
    const inputRef = useRef(null);
    const [messageBox, setMessageBox] = useState({open: false, severity: 'error', title: '', message: ''});
    const svgContext = useContext(SvgContext);
    const {svgs, fetchSvgs, editSvg, removeSvg} = svgContext;
    const changeableFields = ['name', 'structure'];
    const fieldsSpecification = {
        name: {title: 'Name', check: ['notEmpty', 'min3', 'max200']},
        structure: {title: 'Svg content', check: ['notEmpty']}
    };

    useEffect(() => {
        if (svgs == null)
            fetchSvgs();
    }, [svgs, fetchSvgs]);
    const onLoadSvgFromFile = () => {
        inputRef.current.click();
    }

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
            setMessageBox({
                open: true,
                severity: added > 0 ? 'warning' : 'error',
                title: added > 0 ? `${added} of ${files.length} icons added` : 'No icon added',
                message: failed.join('\n')
            });
    }

    const tableColumns = useMemo(() => [
        {
            title: 'Image',
            width: 90,
            sorting: false,
            field: 'structure',
            searchable: false,
            filtering: false,
            editable: "never",
            render: rowData => <IconButton size="small">{parseCustomSvg(rowData.structure, getButtonColor(theme))}</IconButton>,
        },
        getColumnName(),
        getColumnCreatedBy(),
        getColumnCreatedAt(),
        getColumnModifiedBy(),
        getColumnModifiedAt()
    ], [theme]);

    return (
        <div>
            <SettingsGrid
                title='Svg icons'
                tableKey={getProjectTableKey('settings-svg')}
                columns={tableColumns}
                data={svgs ?? NO_SVGS}
                height='100vh'
                onRefresh={() => fetchSvgs()}
                toolbarActions={[{title: 'Load from file', icon: FileOpen, onClick: onLoadSvgFromFile}]}
                editable={{
                    // onRowAdd: newData =>
                    //     new Promise((resolve, reject) => {
                    //         let message = validateItem(newData, fieldsSpecification);
                    //         if (message != null) {
                    //             setMessageBox({
                    //                 open: true,
                    //                 severity: 'warning',
                    //                 title: 'Item is not valid',
                    //                 message: message
                    //             });
                    //             reject();
                    //             return;
                    //         }
                    //
                    //         fetch(getBaseUrl('svg'), getPostOptions(newData))
                    //             .then(handleErrors)
                    //             .catch(error => {
                    //                 setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                    //             })
                    //             .then((svgItem) => {
                    //                 if (svgItem != null) {
                    //                     addSvg(svgItem);
                    //                     resolve();
                    //                 }
                    //             });
                    //     }),

                    onRowUpdate: (newData, oldData) =>
                        new Promise((resolve, reject) => {

                            if (!isItemChanged(oldData, newData, changeableFields)) {
                                setMessageBox({
                                    open: true,
                                    severity: 'info',
                                    title: 'Nothing changed',
                                    message: ''
                                });
                                reject();
                                return;
                            }

                            let message = validateItem(newData, fieldsSpecification);
                            if (message != null) {
                                setMessageBox({
                                    open: true,
                                    severity: 'error',
                                    title: 'Item is not valid',
                                    message: message
                                });
                                reject();
                                return;
                            }

                            fetch(getBaseUrl('svg'), getPutOptions(newData))
                                .then(handleErrors)
                                .catch(error => {
                                    setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                    reject();
                                })
                                .then((svgItem) => {
                                    if (svgItem != null) {
                                        editSvg(svgItem);
                                        resolve();
                                    }
                                });
                        }),

                    // objects that use the icon keep their copy of it
                    onRowDelete: oldData =>
                        new Promise((resolve, reject) => {
                            setTimeout(() => {
                                let e = false;
                                fetch(getBaseUrl(`svg/${oldData.id}`), getDeleteOptions())
                                    .then(handleErrors)
                                    .catch(error => {
                                        e = true;
                                        setMessageBox({open: true, severity: 'error', title: 'Error', message: error});
                                        reject();
                                    })
                                    .then(() => {
                                        if (!e) {
                                            removeSvg(oldData.id);
                                            resolve();
                                        }
                                    });

                            }, 100);
                        }),
                }}
            />
            <MessageBox
                config={messageBox}
                onClose={() => setMessageBox({...messageBox, open: false})}
            />
            <input
                ref={inputRef}
                accept="image/svg+xml,.svg"
                multiple
                type="file"
                onChange={onFileInputChange}
                id="icon-button-file"
                style={{display: 'none',}}
            />
        </div>
    );
}
