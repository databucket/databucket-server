import React from 'react';
import {Box, Paper, Typography} from "@mui/material";

/**
 * A card shown instead of the data when there is nothing the user can see (no bucket, no view of the bucket): what is
 * missing, who can change it and where, and optionally a button that leads there.
 */
export default function EmptyDataState({icon, title, text, action}) {
    return (
        <Box sx={{display: 'flex', justifyContent: 'center', p: 6}}>
            <Paper variant="outlined" sx={{maxWidth: 620, p: 4, textAlign: 'center'}}>
                {icon}
                <Typography variant="h6" sx={{mt: 1}}>{title}</Typography>
                <Typography color="text.secondary" sx={{mt: 1, mb: action ? 3 : 0}}>{text}</Typography>
                {action}
            </Paper>
        </Box>
    );
}

// a place in the application, e.g. Settings → Buckets
export function AppPath({children}) {
    return <Box component="span" sx={{color: 'secondary.main', fontWeight: 'bold'}}>{children}</Box>;
}
