// Icons that come with Databucket, to be loaded into the icons of a project (Settings -> Icons -> From library):
// [{name, svg}], without colors of their own (currentColor), so they take the color of the theme.

const B = 'M32.56 47L20.38 47L20.38 17L31.16 17Q36.95 17 39.96 19.12Q42.98 21.24 42.98 25.28'
    + 'Q42.98 27.61 41.91 29.26Q40.84 30.91 38.76 31.69Q41.11 32.31 42.36 34Q43.62 35.69 43.62 38.12'
    + 'Q43.62 42.53 40.83 44.74Q38.04 46.96 32.56 47ZM32.68 34.25L27.61 34.25L27.61 41.44L32.35 41.44'
    + 'Q34.31 41.44 35.36 40.54Q36.41 39.64 36.41 38.02Q36.41 34.27 32.68 34.25ZM27.61 22.58L27.61 29.51'
    + 'L31.38 29.51Q33.75 29.49 34.76 28.64Q35.77 27.8 35.77 26.15Q35.77 24.25 34.68 23.42Q33.59 22.58 31.16 22.58Z';

const OUTLINE = '<path d="M8.5 6.5H55.5L49.6 54.6Q49.2 57.5 46.3 57.5H17.7Q14.8 57.5 14.4 54.6Z" fill="none"'
    + ' stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>';
const SOLID = 'M6 4L58 4L51.96 55Q51.56 60 46.56 60L17.44 60Q12.44 60 12.04 55Z';
const svg = content => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68">${content}</svg>`;
const square = content => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${content}</svg>`;

export const ICON_LIBRARY = [
    // the bucket of the favicon with a B
    {name: 'databucket-outlined', svg: svg(`${OUTLINE}<path fill="currentColor" fill-rule="evenodd" d="${B}"/>`)},
    {name: 'databucket-filled', svg: svg(`<path fill="currentColor" fill-rule="evenodd" d="${SOLID}${B}"/>`)},
    // the same bucket without the B: for a text in its center
    {name: 'bucket-outlined', svg: svg(OUTLINE)},
    {name: 'bucket-filled', svg: svg(`<path fill="currentColor" d="${SOLID}"/>`)},
    // shapes over the whole icon: for texts on them (also cut out of them)
    {name: 'square-outlined', svg: square('<rect x="2" y="2" width="20" height="20" rx="4" fill="none" stroke="currentColor" stroke-width="2"/>')},
    {name: 'square-filled', svg: square('<rect x="1" y="1" width="22" height="22" rx="5" fill="currentColor"/>')},
    {name: 'circle-outlined', svg: square('<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/>')},
    {name: 'circle-filled', svg: square('<circle cx="12" cy="12" r="11" fill="currentColor"/>')}
];
