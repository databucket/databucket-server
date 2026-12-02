import React, {useState} from 'react';
import {Box, Dialog, Link, ListItem, ListItemIcon, ListItemText, styled, Tooltip, Typography, useTheme} from '@mui/material';
import AccountTreeOutlinedIcon from '@mui/icons-material/AccountTreeOutlined';
import DatabucketLogo from "../utils/DatabucketLogo";
import SpringBootLogo from "../../images/spring-boot-logo.png";
import SpringAiLogo from "../../images/spring-ai-logo.svg";
import PostgresqlLogo from "../../images/postgresql-logo.png";
import DatafakerLogo from "../../images/datafaker-logo.svg";
import SwaggerLogo from "../../images/swagger-logo.png";
import ReactLogo from "../../images/react-js-logo.png";
import ViteLogoLight from "../../images/vite-logo.svg";
import ViteLogoDark from "../../images/vite-logo-white.svg";
import MaterialLogo from "../../images/material-ui-logo.png";
import MaterialTableLogo from "../../images/material-table-logo.png";
import ReactDiffViewerLogo from "../../images/react-diff-viewer-logo.png";
import DockerLogo from "../../images/docker-logo.png";
import {getButtonColor} from "../../utils/MaterialTableHelper";
import {version} from "../../../package.json";


const Root = styled('div')(({theme}) => ({
    padding: theme.spacing(0),
}));

const ICON_HEIGHT = 32;

// what Databucket is built with: the logo links to the project, the tooltip names it
const builtWith = dark => [
    {name: 'Spring Boot', href: 'https://spring.io/projects/spring-boot', logo: SpringBootLogo},
    {name: 'Spring AI', href: 'https://spring.io/projects/spring-ai', logo: SpringAiLogo},
    {name: 'PostgreSQL', href: 'https://www.postgresql.org/', logo: PostgresqlLogo},
    {name: 'Datafaker', href: 'https://www.datafaker.net/', logo: DatafakerLogo},
    {name: 'Swagger', href: 'https://swagger.io/', logo: SwaggerLogo},
    {name: 'React', href: 'https://react.dev/', logo: ReactLogo},
    // a wide logo (brackets around the bolt): lower, so it doesn't look bigger than the others
    {name: 'Vite', href: 'https://vite.dev/', logo: dark ? ViteLogoDark : ViteLogoLight, height: 22},
    {name: 'MUI', href: 'https://mui.com/material-ui/', logo: MaterialLogo},
    {name: 'material-table', href: 'https://material-table-core.github.io/', logo: MaterialTableLogo},
    // no logo of its own
    {name: 'React Awesome Query Builder', href: 'https://github.com/ukrbublik/react-awesome-query-builder', icon: AccountTreeOutlinedIcon},
    {name: 'React Diff Viewer', href: 'https://github.com/Aeolun/react-diff-viewer-continued', logo: ReactDiffViewerLogo},
    {name: 'Docker image', href: 'https://hub.docker.com/r/databucket/databucket-server', logo: DockerLogo},
];

export default function InfoDialog() {

    const theme = useTheme();
    const [open, setOpen] = useState(false);

    const handleClickOpen = () => {
        setOpen(true);
    };
    const handleClose = () => {
        setOpen(false);
    };

    return (
        <Root>
            <ListItem button onClick={handleClickOpen}>
                <ListItemIcon>
                    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill={getButtonColor(theme)}>
                        <path d="M11 7h2v2h-2zm0 4h2v6h-2zm1-9C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
                    </svg>
                </ListItemIcon>
                <ListItemText primary={'Info'}/>
            </ListItem>
            <Dialog
                onClose={handleClose}
                aria-labelledby="customized-dialog-title"
                open={open}
                fullWidth={true}
            >
                <DatabucketLogo style={{display: 'block', margin: '32px auto 13px'}}/>
                <div style={{margin: '20px'}}>
                    <Typography color='secondary'>Version: <b>{version}</b></Typography>
                    <Link target='_blank' href='https://www.databucket.pl' color="primary">www.databucket.pl</Link><br/>
                    <Link target='_blank' href='https://github.com/databucket/databucket-server' color="textSecondary">Source code</Link><br/>
                    <Link target='_blank' href='https://github.com/databucket/databucket-server/wiki' color="textSecondary">Wiki</Link><br/>
                    <Link target='_blank' href='https://github.com/databucket/databucket-server/issues/new' color="textSecondary">Report a bug, propose a new feature, ask a question...</Link><br/>
                    <Link target='_blank' href='https://github.com/databucket/databucket-server/blob/master/LICENSE' color="textSecondary">License: Apache License 2.0</Link><br/>
                </div>

                <Box sx={{mx: '20px', mb: 3}}>
                    <Typography variant="caption" color="text.secondary">Built with</Typography>
                    <Box sx={{display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mt: 1}}>
                        {builtWith(theme.palette.mode === 'dark').map(item => (
                            <Tooltip key={item.name} title={item.name} placement="top">
                                <Link href={item.href} target="_blank" rel="noopener noreferrer" aria-label={item.name}
                                      color="text.primary" sx={{display: 'flex', lineHeight: 0}}>
                                    {item.icon
                                        ? <item.icon sx={{fontSize: ICON_HEIGHT}}/>
                                        : <Box component="img" src={item.logo} alt={item.name}
                                               sx={{height: item.height || ICON_HEIGHT, width: 'auto', display: 'block'}}/>}
                                </Link>
                            </Tooltip>
                        ))}
                    </Box>
                </Box>
            </Dialog>
        </Root>
    );
}
