// The search box of the data tables: a part of the properties (ignoring case), the id (a whole number)
// or the name of a tag of the bucket (a part, ignoring case).
// % and _ are searched as they are, not as LIKE wildcards.
const likeContains = text => '%' + text.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_') + '%';

export const searchLogic = (text, tags) => {
    const parts = [{ilike: [{var: 'properties'}, likeContains(text)]}];
    const trimmed = text.trim();
    if (/^\d{1,15}$/.test(trimmed))
        parts.push({'==': [{var: 'id'}, Number(trimmed)]});
    const lower = trimmed.toLowerCase();
    const tagIds = lower.length > 0 ? (tags || []).filter(tag => tag.name != null && tag.name.toLowerCase().includes(lower))
        .map(tag => tag.id) : [];
    if (tagIds.length > 0)
        parts.push({in: [{var: 'tagId'}, tagIds]});
    return parts.length === 1 ? parts[0] : {or: parts};
};
