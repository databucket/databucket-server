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

export const parseCustomSvg = (markup, color) => {
    const key = `${color}\n${markup}`;
    let html = rendered.get(key);
    if (html === undefined) {
        const svg = toSvgElement(markup);
        if (svg != null) {
            svg.setAttribute('width', '24px');
            svg.setAttribute('height', '24px');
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
