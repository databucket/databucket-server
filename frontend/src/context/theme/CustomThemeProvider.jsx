import React, {useLayoutEffect, useMemo, useState} from "react";
import {getThemeName, saveThemeName} from "../../utils/ConfigurationStorage";
import CustomThemeContext from "./CustomThemeContext";
import {createTheme, ThemeProvider} from "@mui/material";
import {getTheme} from "../../utils/Themes";
import DraggablePaper from "../../components/utils/DraggablePaper";
import {applyJsonColors} from "../../utils/JsonColors";

const draggableDialogs = {
    components: {
        MuiDialog: {
            defaultProps: {
                PaperComponent: DraggablePaper
            }
        },
        MuiDialogTitle: {
            styleOverrides: {
                root: {
                    cursor: 'move',
                    // 56 px with one line of text, as the top bar; a title with large buttons (48 px) has 4 px. A title
                    // with tabs is as high as they are (48 px): the line under the active one lies on its bottom edge
                    paddingTop: 12,
                    paddingBottom: 12
                }
            }
        }
    }
};

const CustomThemeProvider = props => {
    const [mode, setMode] = useState(getThemeName());
    const colorMode = useMemo(() => ({
            toggleColorMode: () => {
                setMode((prevMode) => {
                    let newMode = prevMode === 'light' ? 'dark' : 'light';
                    saveThemeName(newMode);
                    return newMode;
                });
            },
        }), [],
    );
    const theme = useMemo(() => createTheme(getTheme(mode), draggableDialogs), [mode]);
    // global styles that depend on the theme (components/styles/json-editor-styles.css) select by this attribute
    // and use the JSON colors chosen for it
    useLayoutEffect(() => {
        document.documentElement.dataset.theme = mode;
        applyJsonColors(mode);
    }, [mode]);
    return (
        <CustomThemeContext.Provider value={colorMode}>
            <ThemeProvider theme={theme}>
                {props.children}
            </ThemeProvider>
        </CustomThemeContext.Provider>
    );
};

export default CustomThemeProvider;
