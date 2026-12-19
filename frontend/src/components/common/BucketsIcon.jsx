import React from 'react';
import {SvgIcon} from '@mui/material';

// the outline of the bucket of the shapes (utils/IconLibrary, bucket-outlined) and the B of the logo (public/favicon.svg)
const BUCKET = 'M8.5 6.5H55.5L49.6 54.6Q49.2 57.5 46.3 57.5H17.7Q14.8 57.5 14.4 54.6Z';
const LETTER_B = 'M32.56 47L20.38 47L20.38 17L31.16 17Q36.95 17 39.96 19.12Q42.98 21.24 42.98 25.28'
    + 'Q42.98 27.61 41.91 29.26Q40.84 30.91 38.76 31.69Q41.11 32.31 42.36 34Q43.62 35.69 43.62 38.12'
    + 'Q43.62 42.53 40.83 44.74Q38.04 46.96 32.56 47ZM32.68 34.25L27.61 34.25L27.61 41.44L32.35 41.44'
    + 'Q34.31 41.44 35.36 40.54Q36.41 39.64 36.41 38.02Q36.41 34.27 32.68 34.25ZM27.61 22.58L27.61 29.51'
    + 'L31.38 29.51Q33.75 29.49 34.76 28.64Q35.77 27.8 35.77 26.15Q35.77 24.25 34.68 23.42Q33.59 22.58 31.16 22.58Z';

/** The outline of a bucket with a solid B (as the icon of the example buckets): the area Data. */
export default function BucketsIcon(props) {
    return (
        <SvgIcon viewBox="-2 -2 68 68" {...props}>
            <path d={BUCKET} fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round"/>
            <path d={LETTER_B} fillRule="evenodd"/>
        </SvgIcon>
    );
}
