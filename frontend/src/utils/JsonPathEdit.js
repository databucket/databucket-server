import {JSONPath} from "jsonpath-plus";

// Editing the part of the properties that a JSON path picks (Data details).
// One match is shown as the value itself, more as an array of them. The edited part goes back to the places it
// came from; it can't when the matches overlap (e.g. "$..*") - then the part is only shown.

const unescape = token => token.replace(/~1/g, '/').replace(/~0/g, '~');

const overlap = pointers => pointers.some(a => pointers.some(b => a !== b && (a === '' || b.startsWith(a + '/'))));

// {value, pointers, editable}; an invalid path picks nothing
export function pickJsonPath(path, json) {
    let matches = [];
    try {
        matches = JSONPath({path, json, resultType: 'all'}) ?? [];
    } catch (err) {
        return {value: [], pointers: [], editable: false};
    }
    const pointers = matches.map(match => match.pointer);
    return {
        value: matches.length === 1 ? matches[0].value : matches.map(match => match.value),
        pointers,
        editable: pointers.length > 0 && new Set(pointers).size === pointers.length && !overlap(pointers)
    };
}

function setAt(json, pointer, value) {
    if (pointer === '')
        return value;
    const tokens = pointer.split('/').slice(1).map(unescape);
    let node = json;
    for (const token of tokens.slice(0, -1))
        node = node[token];
    node[tokens[tokens.length - 1]] = value;
    return json;
}

// The properties with the edited part put back, or null when it doesn't fit (another number of values)
export function putJsonPath(json, picked, edited) {
    if (!picked.editable)
        return null;
    const values = picked.pointers.length === 1 ? [edited] : edited;
    if (!Array.isArray(values) || values.length !== picked.pointers.length)
        return null;
    let result = structuredClone(json);
    picked.pointers.forEach((pointer, i) => {
        result = setAt(result, pointer, values[i]);
    });
    return result;
}
