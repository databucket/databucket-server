import React from 'react';
import {SvgIcon} from '@mui/material';

// the filled bucket of the shapes (utils/IconLibrary, 64 x 64)
const BUCKET = 'M6 4L58 4L51.96 55Q51.56 60 46.56 60L17.44 60Q12.44 60 12.04 55Z';
// the small gear of the Material icon "ManageAccounts" (Management), in the bottom right corner (24 x 24)
const GEAR = 'M20.75,16c0-0.22-0.03-0.42-0.06-0.63l1.14-1.01l-1-1.73l-1.45,0.49c-0.32-0.27-0.68-0.48-1.08-0.63L18,11h-2l-0.3,1.49 '
    + 'c-0.4,0.15-0.76,0.36-1.08,0.63l-1.45-0.49l-1,1.73l1.14,1.01c-0.03,0.21-0.06,0.41-0.06,0.63s0.03,0.42,0.06,0.63l-1.14,1.01 '
    + 'l1,1.73l1.45-0.49c0.32,0.27,0.68,0.48,1.08,0.63L16,21h2l0.3-1.49c0.4-0.15,0.76-0.36,1.08-0.63l1.45,0.49l1-1.73l-1.14-1.01 '
    + 'C20.72,16.42,20.75,16.22,20.75,16z M17,18c-1.1,0-2-0.9-2-2s0.9-2,2-2s2,0.9,2,2S18.1,18,17,18z';

/** A bucket with the gear of Management in its bottom right corner: the page Buckets of Settings. */
export default function BucketSettingsIcon(props) {
    return (
        <SvgIcon viewBox="0 0 24 24" {...props}>
            <defs>
                {/* a gap around the gear, as between the person and the gear of Management */}
                <mask id="bucket-settings-icon" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                    <rect width="24" height="24" fill="white"/>
                    <circle cx="17" cy="16" r="6.3" fill="black"/>
                </mask>
            </defs>
            <g mask="url(#bucket-settings-icon)">
                <path d={BUCKET} transform="translate(0.3 1.9) scale(0.28)"/>
            </g>
            <path d={GEAR}/>
        </SvgIcon>
    );
}
