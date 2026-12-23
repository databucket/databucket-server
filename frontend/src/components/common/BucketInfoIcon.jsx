import React from 'react';
import {SvgIcon} from '@mui/material';

const MASK = 'bucket-info-icon-mask';

/** An outlined bucket with an "i" in its corner: Bucket info (the plain "i" is Info about the application). */
export default function BucketInfoIcon(props) {
    return (
        <SvgIcon viewBox="-2 -2 68 68" {...props}>
            {/* a gap around the "i" */}
            <mask id={MASK} maskUnits="userSpaceOnUse" x="-2" y="-2" width="68" height="68">
                <path d="M-2-2H66V66H-2Z" fill="#fff"/>
                <circle cx="48" cy="46" r="20" fill="#000"/>
            </mask>
            <path d="M8.5 6.5H55.5L49.6 54.6Q49.2 57.5 46.3 57.5H17.7Q14.8 57.5 14.4 54.6Z" mask={`url(#${MASK})`}
                  fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/>
            <path fillRule="evenodd" d="M48 30a16 16 0 1 0 .01 0ZM48 34.5a3.2 3.2 0 1 1-.01 0ZM45.2 43.5H50.8V56H45.2Z"/>
        </SvgIcon>
    );
}
