import React from 'react';
import {SvgIcon} from '@mui/material';

// one bucket: a rim over a body narrowing to a rounded bottom, 15 x 14.5 from its top left corner
const BUCKET = 'M0 0H15V1.8H14.47L13.2 13.7Q13.1 14.5 12.3 14.5H2.7Q1.9 14.5 1.8 13.7L0.53 1.8H0Z';
// the letter B of the logo (public/favicon.svg, 64 x 64, centered at 32 32)
const LETTER_B = 'M32.56 47L20.38 47L20.38 17L31.16 17Q36.95 17 39.96 19.12Q42.98 21.24 42.98 25.28L42.98 25.28Q42.98 27.61 41.91 29.26Q40.84 30.91 38.76 31.69L38.76 31.69Q41.11 32.31 42.36 34.00Q43.62 35.69 43.62 38.12L43.62 38.12Q43.62 42.53 40.83 44.74Q38.04 46.96 32.56 47L32.56 47ZM32.68 34.25L27.61 34.25L27.61 41.44L32.35 41.44Q34.31 41.44 35.36 40.54Q36.41 39.64 36.41 38.02L36.41 38.02Q36.41 34.27 32.68 34.25L32.68 34.25ZM27.61 22.58L27.61 29.51L31.38 29.51Q33.75 29.49 34.76 28.64Q35.77 27.80 35.77 26.15L35.77 26.15Q35.77 24.25 34.68 23.42Q33.59 22.58 31.16 22.58L31.16 22.58L27.61 22.58Z';

/** Two buckets, one behind another, a B cut out of the front one: the area Data (the data of the buckets). */
export default function BucketsIcon(props) {
    return (
        <SvgIcon viewBox="0 0 24 24" {...props}>
            <defs>
                {/* the back bucket is cut around the front one: a gap in the color of what is under the icon */}
                <mask id="buckets-icon-back" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                    <rect width="24" height="24" fill="white"/>
                    <path d={BUCKET} transform="translate(3 8)" fill="black" stroke="black" strokeWidth="2.4"
                          strokeLinejoin="round"/>
                </mask>
                {/* the B of the front bucket */}
                <mask id="buckets-icon-front" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
                    <rect width="24" height="24" fill="white"/>
                    <path d={LETTER_B} fillRule="evenodd" transform="translate(3.05 8.05) scale(0.233)" fill="black"/>
                </mask>
            </defs>
            {/* the mask on a group: in the coordinates of the icon, not of the moved bucket */}
            <g mask="url(#buckets-icon-back)">
                <path d={BUCKET} transform="translate(6 1.5)"/>
            </g>
            <g mask="url(#buckets-icon-front)">
                <path d={BUCKET} transform="translate(3 8)"/>
            </g>
        </SvgIcon>
    );
}
