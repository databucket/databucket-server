// Icons that come with Databucket, to be loaded into the icons of a project (Settings -> Icons -> Load: Shape):
// [{name, svg}], without colors of their own (currentColor), so they take the color of the theme. They are shapes
// for the texts of an icon (top, center, bottom, also cut out of a filled shape), e.g. the B of Databucket.

const BUCKET = 'M8.5 6.5H55.5L49.6 54.6Q49.2 57.5 46.3 57.5H17.7Q14.8 57.5 14.4 54.6Z';
const SOLID_BUCKET = 'M6 4L58 4L51.96 55Q51.56 60 46.56 60L17.44 60Q12.44 60 12.04 55Z';
const bucket = content => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 68 68">${content}</svg>`;
const square = content => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${content}</svg>`;

const outline = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>`;
const fill = d => `<path d="${d}" fill="currentColor"/>`;

// [name, the outline of the shape (its line inside the 24x24 box), the filled shape (a little larger: as far as the
// outer edge of the line), lines drawn inside the outlined one only]
const SHAPES = [
    ['square', 'M6 2H18Q22 2 22 6V18Q22 22 18 22H6Q2 22 2 18V6Q2 2 6 2Z',
        'M6 1H18Q23 1 23 6V18Q23 23 18 23H6Q1 23 1 18V6Q1 1 6 1Z'],
    ['circle', 'M12 2A10 10 0 1 1 12 22A10 10 0 1 1 12 2Z', 'M12 1A11 11 0 1 1 12 23A11 11 0 1 1 12 1Z'],
    ['hexagon', 'M12 2L20.7 7V17L12 22L3.3 17V7Z', 'M12 0.8L21.7 6.4V17.6L12 23.2L2.3 17.6V6.4Z'],
    ['diamond', 'M12 1.5L22.5 12L12 22.5L1.5 12Z', 'M12 0.2L23.8 12L12 23.8L0.2 12Z'],
    ['triangle', 'M12 2.5L22.5 21H1.5Z', 'M12 0.5L23.8 22H0.2Z'],
    ['shield', 'M12 2L20.5 5.2V11.5Q20.5 18.5 12 22Q3.5 18.5 3.5 11.5V5.2Z',
        'M12 0.9L21.5 4.5V11.5Q21.5 19.2 12 23.1Q2.5 19.2 2.5 11.5V4.5Z'],
    ['document', 'M5 2H14.5L20 7.5V22H5Z', 'M4 1H14.9L21 7.1V23H4Z', 'M14.5 2V7.5H20'],
    ['folder', 'M2.5 4H9L11 6.5H21.5V20.5H2.5Z', 'M1.5 3H9.5L11.5 5.5H22.5V21.5H1.5Z'],
    ['database', 'M3 5.5V18.5A9 3 0 0 0 21 18.5V5.5A9 3 0 0 0 3 5.5Z',
        'M2 5.5A10 4 0 0 1 22 5.5V18.5A10 4 0 0 1 2 18.5Z', 'M3 5.5A9 3 0 0 0 21 5.5'],
    ['message', 'M4 3H20Q22 3 22 5V15Q22 17 20 17H10L5.5 21V17H4Q2 17 2 15V5Q2 3 4 3Z',
        'M4 2H20Q23 2 23 5V15Q23 18 20 18H10.4L4.5 23V18H4Q1 18 1 15V5Q1 2 4 2Z'],
    ['label', 'M2 7Q2 5 4 5H16L22 12L16 19H4Q2 19 2 17Z', 'M1 7Q1 4 4 4H16.5L23.3 12L16.5 20H4Q1 20 1 17Z']
];

export const ICON_LIBRARY = [
    // the bucket of Databucket, for a text in its center
    {name: 'bucket-outlined', svg: bucket(`<path d="${BUCKET}" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>`)},
    {name: 'bucket-filled', svg: bucket(fill(SOLID_BUCKET))},
    ...SHAPES.flatMap(([name, line, solid, inside]) => [
        {name: `${name}-outlined`, svg: square(outline(line) + (inside != null ? outline(inside) : ''))},
        {name: `${name}-filled`, svg: square(fill(solid))}
    ])
];
