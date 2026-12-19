import parse from "html-react-parser";
import DOMPurify from "dompurify";

// The same limit as the server (SvgCheck)
export const SVG_MAX_LENGTH = 32 * 1024;

// An icon is shown to every member of the project: only what draws a picture is kept, no scripts, links,
// styles, foreign content or external resources (the server checks icons too, this also covers older ones)
const PURIFY = {
    USE_PROFILES: {svg: true, svgFilters: true},
    // <use> of a <symbol> in the icon (icon sets use it); a reference outside the icon is removed by the hook below
    ADD_TAGS: ['use'],
    FORBID_TAGS: ['style', 'a', 'image', 'foreignObject', 'script'],
    RETURN_DOM_FRAGMENT: true
};

// url(...) that doesn't point into the icon itself (url(#gradient), url('#gradient'))
const EXTERNAL_URL = /url\((?!\s*['"]?#)/i;

DOMPurify.addHook('afterSanitizeAttributes', node => {
    if (node.attributes == null)
        return;
    for (const attribute of [...node.attributes]) {
        const name = attribute.name.toLowerCase();
        const isLink = name === 'href' || name.endsWith(':href');
        if ((isLink && !attribute.value.trim().startsWith('#')) || EXTERNAL_URL.test(attribute.value))
            node.removeAttribute(attribute.name);
    }
});

/**
 * The sanitized <svg> element of an icon: either a whole <svg> (of any size) or, as icons were stored before,
 * only its content, drawn in a 24x24 box. Null when there is no svg in it.
 */
export const toSvgElement = (markup) => {
    if (markup == null || markup.trim() === '')
        return null;
    const source = markup.trim().toLowerCase().startsWith('<svg') ? markup : `<svg viewBox="0 0 24 24">${markup}</svg>`;
    // DOMPurify 3.5.1+: RETURN_DOM_FRAGMENT may give null (nothing left)
    const fragment = DOMPurify.sanitize(source, PURIFY);
    const svg = fragment == null ? null : [...fragment.children].find(child => child.localName === 'svg');
    if (svg == null)
        return null;
    // without a viewBox the picture is drawn at its own size: scale it from its width and height
    if (!svg.hasAttribute('viewBox')) {
        const width = parseFloat(svg.getAttribute('width'));
        const height = parseFloat(svg.getAttribute('height'));
        svg.setAttribute('viewBox', width > 0 && height > 0 ? `0 0 ${width} ${height}` : '0 0 24 24');
    }
    return svg;
}

// rendered icons by color and markup (tables render the same icons over and over)
const rendered = new Map();

// in the cached markup the ids of an icon start with ID_PREFIX, replaced by a prefix unique for each shown icon
const ID_PREFIX = '__svg-id__';
let shownIcons = 0;

/**
 * Icons are put into the page as they are, so their ids (id="g" of a gradient, a clipPath, a <symbol>…) would be
 * shared by the whole page: url(#g) of one icon would draw the gradient of another, and of the same icon
 * hidden elsewhere (display: none) draw nothing. The ids and the references to them get the ID_PREFIX.
 */
const prefixIds = (svg) => {
    const elements = [svg, ...svg.getElementsByTagName('*')];
    const ids = new Set(elements.map(element => element.getAttribute('id')).filter(id => id != null && id !== ''));
    if (ids.size === 0)
        return;
    const prefixed = id => ids.has(id) ? ID_PREFIX + id : id;
    for (const element of elements)
        for (const attribute of [...element.attributes]) {
            const name = attribute.name.toLowerCase();
            let value = attribute.value;
            if (name === 'id')
                value = prefixed(value);
            else if ((name === 'href' || name.endsWith(':href')) && value.trim().startsWith('#'))
                value = '#' + prefixed(value.trim().slice(1));
            else
                value = value.replace(/url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/gi, (match, quote, id) => `url(#${prefixed(id)})`);
            if (value !== attribute.value)
                element.setAttributeNS(attribute.namespaceURI, attribute.name, value);
        }
}

const PAINTS = ['fill', 'stroke', 'stop-color', 'color'];

// [r, g, b] of a color written as #rgb, #rrggbb, rgb(...) or black; null for any other (none, currentColor, url(#…), names)
const rgbOf = value => {
    const color = value.trim().toLowerCase();
    if (color === 'black')
        return [0, 0, 0];
    let match = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
    if (match != null) {
        const hex = match[1].length === 3 ? [...match[1]].map(c => c + c).join('') : match[1];
        return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
    }
    match = color.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
    return match != null ? match.slice(1, 4).map(Number) : null;
};

// black or a dark grey: the color an icon file has when it was drawn for a light background
const isDarkGrey = ([r, g, b]) => Math.max(r, g, b) <= 0x70 && Math.max(r, g, b) - Math.min(r, g, b) <= 0x18;

/**
 * An icon drawn in one dark grey or black (as most icon files) is drawn in the color of the theme instead, as the
 * built-in icons are: in the dark theme it would hardly be seen. An icon with other colors (a flag, a logo) stays.
 * Masks and filters are left alone: their black and white say what is drawn (the texts of an icon use them).
 */
const followTheme = (svg) => {
    const paints = [];
    for (const element of [svg, ...svg.getElementsByTagName('*')]) {
        if (element.closest('mask, filter') != null)
            continue;
        for (const name of PAINTS) {
            const value = element.getAttribute(name);
            if (value != null)
                paints.push({element, name, value});
        }
        const style = element.getAttribute('style');
        if (style != null)
            for (const [, name, value] of style.matchAll(/(?:^|;)\s*(fill|stroke|stop-color|color)\s*:\s*([^;]+)/gi))
                paints.push({element, name: name.toLowerCase(), value, style: true});
    }
    const colors = paints.map(paint => ({...paint, rgb: rgbOf(paint.value)})).filter(({rgb}) => rgb != null);
    if (colors.length === 0 || !colors.every(({rgb}) => isDarkGrey(rgb)))
        return;
    for (const {element, name, style} of colors) {
        if (style)
            element.style.setProperty(name, 'currentColor');
        else
            element.setAttribute(name, 'currentColor');
    }
};

export const parseCustomSvg = (markup, color) => {
    const key = `${color}\n${markup}`;
    let html = rendered.get(key);
    if (html === undefined) {
        const svg = toSvgElement(markup);
        if (svg != null) {
            svg.setAttribute('width', '24px');
            svg.setAttribute('height', '24px');
            followTheme(svg);
            if (color != null) {
                // filled icons take the color as their fill, outlined ones (stroke="currentColor") as the current color
                if (!svg.hasAttribute('fill'))
                    svg.setAttribute('fill', color);
                svg.style.color = color;
            }
            prefixIds(svg);
            html = svg.outerHTML;
        } else
            html = '';
        if (rendered.size > 500)
            rendered.clear();
        rendered.set(key, html);
    }
    if (html === '')
        return null;
    return parse(html.includes(ID_PREFIX) ? html.replaceAll(ID_PREFIX, `svg${++shownIcons}-`) : html);
};

// what a class rule of a <style> may set on a shape; no url() other than into the icon (url(#gradient))
const STYLE_PROPERTIES = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity',
    'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity',
    'clip-rule', 'stop-color', 'stop-opacity', 'display', 'visibility'];

/**
 * Editors such as Adobe Illustrator keep the colors in a <style> as classes (.st0{fill:#E30613;}). A <style> is never
 * shown (it would apply to the whole page), so the simple class rules are written to the shapes as attributes instead.
 */
const inlineClassStyles = (root) => {
    const rules = {};
    for (const style of [...root.getElementsByTagName('style')]) {
        const css = style.textContent.replace(/\/\*[\s\S]*?\*\//g, '');
        for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
            const declarations = body.split(';')
                .map(declaration => declaration.split(':'))
                .filter(parts => parts.length === 2)
                .map(([name, value]) => [name.trim().toLowerCase(), value.replace(/!important/i, '').trim()])
                .filter(([name, value]) => STYLE_PROPERTIES.includes(name) && value !== ''
                    && !EXTERNAL_URL.test(value) && !/[<>"]|expression|javascript/i.test(value));
            for (const selector of selectors.split(',').map(s => s.trim()))
                if (/^\.[\w-]+$/.test(selector))
                    rules[selector.slice(1)] = [...(rules[selector.slice(1)] ?? []), ...declarations];
        }
    }
    // a class rule wins over the attributes of the element, as in CSS (its own style attribute still wins over both)
    for (const element of [...root.getElementsByTagName('*')])
        for (const name of (element.getAttribute('class') ?? '').split(/\s+/))
            for (const [property, value] of rules[name] ?? [])
                element.setAttribute(property, value);
}

/**
 * An uploaded SVG file as an icon: the whole <svg> element, sanitized, without the XML declaration, DOCTYPE or
 * comments around it. A single color set on the root (e.g. fill="#5f6368") is removed, so that the icon takes the
 * color of the theme, as the built-in icons do; colors inside the icon stay, also those set by classes of a <style>.
 * Throws the reason it can't be an icon.
 */
export const prepareSvgIcon = (text) => {
    const document = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = document.documentElement;
    if (document.getElementsByTagName('parsererror').length > 0 || root.localName !== 'svg')
        throw "It isn't an SVG file";

    inlineClassStyles(root);

    const isColor = value => value != null && !['none', 'currentcolor', 'inherit'].includes(value.trim().toLowerCase())
        && !value.trim().toLowerCase().startsWith('url(');
    if (isColor(root.getAttribute('fill')))
        root.removeAttribute('fill');
    if (isColor(root.getAttribute('stroke')))
        root.setAttribute('stroke', 'currentColor');

    const svg = toSvgElement(new XMLSerializer().serializeToString(root));
    if (svg == null || svg.children.length === 0)
        throw "There is nothing to draw in it";
    // the size comes from the viewBox; the icon is drawn at the size of the place it is shown in
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.removeAttribute('class');
    svg.removeAttribute('id');

    const structure = svg.outerHTML;
    if (structure.length > SVG_MAX_LENGTH)
        throw `It is larger than ${SVG_MAX_LENGTH / 1024} KB`;
    return structure;
}

// An icon with short texts at the top, in the center and/or at the bottom (e.g. DOP), each in its font and size, with
// or without a picture, all in one <svg> of 24x24: the picture is an inner <svg> with PICTURE_ID, the texts <text>
// elements with the ids of TEXT_IDS (their font and size in FONT_ATTRIBUTE and SIZE_ATTRIBUTE, only when not the
// default), so that they can be read back and changed. The texts at the top and the bottom take room from the picture,
// or lie on it (over, OVER_ATTRIBUTE); the picture has its size (%) of the room left (PICTURE_SIZE_ATTRIBUTE). A text on
// the picture (the center one always) is always seen, whatever the picture: its letters are cut out of the picture and
// drawn only where there is no picture (two masks: GAP_ID = the picture without the letters, HOLE_ID = the letters
// without the picture, made black by BLACK_ID). cutOut: the letters are only cut out (for a filled shape, as the B of
// Databucket), then the <text> stays hidden, to keep the text.
const SVG_NS = 'http://www.w3.org/2000/svg';
const PICTURE_ID = 'db-picture';
const TEXT_IDS = {top: 'db-text-top', center: 'db-text-center', bottom: 'db-text-bottom'};
const PLACES = Object.keys(TEXT_IDS);
const GAP_ID = 'db-text-gap';
const HOLE_ID = 'db-picture-hole';
const BLACK_ID = 'db-black';
export const ICON_TEXT_MAX = 8;
const FONT_SIZE = 7.5;
// up to this many characters a text has its own width, a longer one is squeezed into its room
const FREE_LENGTH = 4;

export const ICON_FONTS = [
    {value: 'roboto', text: 'Roboto', family: 'Roboto, Helvetica, Arial, sans-serif'},
    {value: 'arial', text: 'Arial', family: 'Arial, Helvetica, sans-serif'},
    {value: 'serif', text: 'Serif', family: 'Georgia, "Times New Roman", Times, serif'},
    {value: 'mono', text: 'Monospace', family: '"Courier New", Courier, monospace'}
];
export const ICON_TEXT_SIZES = [60, 70, 80, 90, 100, 110, 120, 130, 140, 150];
const DEFAULT_FONT = 'roboto';
const DEFAULT_SIZE = 100;
const FONT_ATTRIBUTE = 'data-db-font';
const SIZE_ATTRIBUTE = 'data-db-size';
const OVER_ATTRIBUTE = 'data-db-over';
const PICTURE_SIZE_ATTRIBUTE = 'data-db-size';
export const ICON_PICTURE_SIZES = [30, 40, 50, 60, 70, 80, 90, 100];
const NO_TEXT = {text: '', font: DEFAULT_FONT, size: DEFAULT_SIZE, over: false, cutOut: false};

// a non-breaking space would be written as &nbsp;, which isn't XML
const cleanText = text => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, ICON_TEXT_MAX);

const byId = (svg, id) => svg == null ? null : [...svg.getElementsByTagName('*')].find(element => element.getAttribute('id') === id);

const textOf = element => {
    if (element == null)
        return NO_TEXT;
    const font = element.getAttribute(FONT_ATTRIBUTE);
    const size = Number(element.getAttribute(SIZE_ATTRIBUTE));
    return {text: element.textContent ?? '', font: ICON_FONTS.some(({value}) => value === font) ? font : DEFAULT_FONT,
        size: ICON_TEXT_SIZES.includes(size) ? size : DEFAULT_SIZE, over: element.getAttribute(OVER_ATTRIBUTE) === 'true',
        cutOut: element.getAttribute('visibility') === 'hidden'};
};

/**
 * The parts of an icon: {picture (its markup, '' when the icon is only texts), pictureSize (%), top, center, bottom
 * ({text, font, size, over, cutOut})}; an icon that isn't made here is all picture.
 */
export const iconParts = (markup) => {
    const svg = toSvgElement(markup);
    const texts = Object.fromEntries(PLACES.map(place => [place, byId(svg, TEXT_IDS[place])]));
    const picture = byId(svg, PICTURE_ID);
    if (picture == null && PLACES.every(place => texts[place] == null))
        return {picture: markup ?? '', pictureSize: 100, top: NO_TEXT, center: NO_TEXT, bottom: NO_TEXT};
    let own = '';
    let pictureSize = 100;
    if (picture != null) {
        const copy = picture.cloneNode(true);
        const size = Number(copy.getAttribute(PICTURE_SIZE_ATTRIBUTE));
        pictureSize = ICON_PICTURE_SIZES.includes(size) ? size : 100;
        ['id', 'x', 'y', 'width', 'height', PICTURE_SIZE_ATTRIBUTE].forEach(name => copy.removeAttribute(name));
        own = copy.outerHTML;
    }
    return {picture: own, pictureSize, ...Object.fromEntries(PLACES.map(place => [place, textOf(texts[place])]))};
};

const element = (name, attributes) => {
    const created = document.createElementNS(SVG_NS, name);
    Object.entries(attributes).forEach(([key, value]) => created.setAttribute(key, String(value)));
    return created;
};

// a <text> of the given size in its font, squeezed into the width when it is longer
const textElement = (part, attributes, fontSize, width) => {
    const family = (ICON_FONTS.find(({value}) => value === part.font) ?? ICON_FONTS[0]).family;
    const text = element('text', {'text-anchor': 'middle', 'font-size': fontSize, 'font-weight': 'bold',
        'font-family': family, ...attributes});
    if (part.font !== DEFAULT_FONT)
        text.setAttribute(FONT_ATTRIBUTE, part.font);
    if (part.size !== DEFAULT_SIZE)
        text.setAttribute(SIZE_ATTRIBUTE, String(part.size));
    if (part.over)
        text.setAttribute(OVER_ATTRIBUTE, 'true');
    // a rough width of bold capitals
    if (part.text.length > FREE_LENGTH || part.text.length * fontSize * 0.68 > width) {
        text.setAttribute('textLength', String(width));
        text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
    text.textContent = part.text;
    return text;
};

const partOf = part => ({text: cleanText(part?.text), font: part?.font ?? DEFAULT_FONT,
    size: ICON_TEXT_SIZES.includes(part?.size) ? part.size : DEFAULT_SIZE, over: part?.over === true, cutOut: part?.cutOut === true});

/** The markup of an icon from its parts (as iconParts gives them): the picture itself when nothing is set, '' when nothing. */
export const iconWithTexts = (picture, parts) => {
    const {top, center, bottom} = Object.fromEntries(PLACES.map(place => [place, partOf(parts?.[place])]));
    const pictureSize = ICON_PICTURE_SIZES.includes(parts?.pictureSize) ? parts.pictureSize : 100;
    const source = toSvgElement(picture);
    if (top.text === '' && center.text === '' && bottom.text === '' && (source == null || pictureSize === 100))
        return source != null ? picture : '';

    // a whole SVG file: its markup can be saved as a file and opened elsewhere
    const svg = element('svg', {xmlns: SVG_NS, viewBox: '0 0 24 24'});
    const topSize = FONT_SIZE * top.size / 100;
    const bottomSize = FONT_SIZE * bottom.size / 100;
    // the room the texts at the top and bottom leave (unless they lie on the picture): at least a quarter of the icon
    const y = top.text !== '' && !top.over ? topSize * 0.93 : 0;
    const room = Math.max(6, 24 - y - (bottom.text !== '' && !bottom.over ? bottomSize : 0));
    // the picture in the middle of the room, at its size
    const size = room * pictureSize / 100;

    let inner = null;
    if (source != null) {
        inner = source.cloneNode(true);
        inner.removeAttribute('xmlns');
        Object.entries({id: PICTURE_ID, x: (24 - size) / 2, y: y + (room - size) / 2, width: size, height: size})
            .forEach(([name, value]) => inner.setAttribute(name, String(value)));
        if (pictureSize !== 100)
            inner.setAttribute(PICTURE_SIZE_ATTRIBUTE, String(pictureSize));
    }

    // [part, attributes, font size, width, on the picture]
    const texts = [];
    if (top.text !== '')
        texts.push([top, {id: TEXT_IDS.top, x: 12, y: topSize * 0.827}, topSize, 23, top.over]);
    if (center.text !== '') {
        // within the middle of the picture (the inside of a bucket): one letter as large as the B of Databucket (0.62
        // of the picture), a longer text smaller, as wide as it can be (bold capitals: about 0.68 of the size each),
        // then its own size; without a picture the text has the whole room
        const box = inner != null ? size : room;
        const scale = center.size / 100;
        const share = inner != null ? 0.62 : 0.92;
        const width = Math.min(23, box * share * Math.max(scale, 1));
        const fontSize = scale * Math.min(box * (inner != null ? 0.62 : 0.75), box * share / (center.text.length * 0.68));
        // the middle of capitals (0.71 of the size high) in the middle of the room
        texts.push([center, {id: TEXT_IDS.center, x: 12, y: y + room / 2 + fontSize * 0.355}, fontSize, width, true]);
    }
    if (bottom.text !== '')
        texts.push([bottom, {id: TEXT_IDS.bottom, x: 12, y: 24 - bottomSize * 0.133}, bottomSize, 23, bottom.over]);

    // the texts on the picture: cut out of it, and drawn where there is no picture (unless only cut out)
    const onPicture = inner == null ? [] : texts.filter(([, , , , over]) => over);
    const cutOut = part => inner != null && part.cutOut && (part === center || part.over);
    const drawn = texts.filter(([part, , , , over]) => !(over && inner != null) || !cutOut(part));
    const masked = (mask, child) => {
        const group = element('g', {mask: `url(#${mask})`});
        group.appendChild(child);
        return group;
    };
    if (onPicture.length > 0) {
        const defs = element('defs', {});
        const gap = element('mask', {id: GAP_ID, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 24, height: 24});
        gap.appendChild(element('rect', {width: 24, height: 24, fill: 'white'}));
        onPicture.forEach(([part, {id, ...place}, fontSize, width]) =>
            gap.appendChild(textElement(part, {...place, fill: 'black'}, fontSize, width)));
        defs.appendChild(gap);
        // the picture all black (its own colors too), as a mask: no text drawn on it
        const black = element('filter', {id: BLACK_ID});
        black.appendChild(element('feColorMatrix', {type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'}));
        defs.appendChild(black);
        const hole = element('mask', {id: HOLE_ID, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 24, height: 24});
        hole.appendChild(element('rect', {width: 24, height: 24, fill: 'white'}));
        hole.appendChild(element('use', {href: `#${PICTURE_ID}`, filter: `url(#${BLACK_ID})`}));
        defs.appendChild(hole);
        svg.appendChild(defs);
        svg.appendChild(masked(GAP_ID, inner));
    } else if (inner != null)
        svg.appendChild(inner);

    drawn.forEach(([part, attributes, fontSize, width, over]) => {
        const text = textElement(part, attributes, fontSize, width);
        svg.appendChild(over && inner != null ? masked(HOLE_ID, text) : text);
    });
    // the cut out ones only keep their text
    texts.filter(([part, , , , over]) => over && cutOut(part)).forEach(([part, attributes, fontSize, width]) =>
        svg.appendChild(textElement(part, {...attributes, visibility: 'hidden'}, fontSize, width)));
    return svg.outerHTML;
};
