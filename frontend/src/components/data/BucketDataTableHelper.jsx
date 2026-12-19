import {createEnumLookup, createTagLookup, createUserLookup} from "../../utils/JsonHelper";

// the columns of a view for BucketDataGrid, in the order of the columns definition
export default function prepareTableColumns(columns, tags, enums, users) {
    if (columns == null)
        return [];
    const {columns: definitions, properties} = columns.configuration;
    // every column is shown: 'enabled' of older definitions is ignored (Hidden = hidden at first)
    return definitions.map(column => prepareColumn(column, properties, tags, enums, users));
}

const prepareColumn = (column, properties, tags, enums, users) => {
    const userLookup = createUserLookup(users);

    const colDef = {
        editable: column.editable,
        filtering: column.filtering,
        hidden: column.hidden != null ? column.hidden : false,
        // the width from the definition: the minimum of the column
        width: column.width,
        // always as wide as the values
        fullValue: column.fullValue
    };

    switch (column.uuid) {
        case "uuid_data_id":
            return {
                title: "Id",
                field: 'Id',
                source: 'id',
                type: 'numeric',
                ...colDef
            };
        case "uuid_tag_id":
            const tagLookup = createTagLookup(tags);
            return {
                title: "Tag",
                field: 'Tag',
                source: 'tagId',
                type: 'numeric',
                lookup: tagLookup,
                ...colDef
            };
        case "uuid_reserved":
            return {
                title: "Reserved",
                field: 'Reserved',
                source: 'reserved',
                type: 'boolean',
                ...colDef
            };
        case "uuid_owner":
            return {
                title: "Owner",
                field: 'Owner',
                source: 'owner',
                type: 'string',
                lookup: userLookup,
                ...colDef
            };
        case "uuid_created_at":
            return {
                title: "Created at",
                field: 'Created at',
                source: 'createdAt',
                type: 'datetime',
                ...colDef
            };
        case "uuid_created_by":
            return {
                title: "Created by",
                field: 'Created by',
                source: 'createdBy',
                type: 'string',
                lookup: userLookup,
                ...colDef
            };
        case "uuid_modified_at":
            return {
                title: "Modified at",
                field: 'Modified at',
                source: 'modifiedAt',
                type: 'datetime',
                ...colDef
            };
        case "uuid_modified_by":
            return {
                title: "Modified by",
                field: 'Modified by',
                source: 'modifiedBy',
                type: 'string',
                lookup: userLookup,
                ...colDef
            };
        default:
            const property = properties.filter(prop => prop.uuid === column.uuid)[0];
            if (property.enumId != null && property.enumId > 0) {
                const enumObj = enums.filter(en => en.id === property.enumId)[0];
                const propLookup = createEnumLookup(enumObj);

                if (enumObj.iconsEnabled) {
                    return {
                        title: property.title,
                        field: property.title,
                        source: property.path,
                        type: 'string',
                        lookup: propLookup,
                        // the items with their icons
                        enumItems: enumObj.items,
                        ...colDef
                    };
                } else {
                    return {
                        title: property.title,
                        field: property.title,
                        source: property.path,
                        type: 'string',
                        lookup: propLookup,
                        ...colDef
                    };
                }
            } else
                return {
                    title: property.title,
                    field: property.title,
                    source: property.path,
                    type: property.type,
                    ...colDef
                };
    }
}

// the lists of the project may still be loading (null): nothing of them belongs to the bucket yet
export const getBucketTags = (activeBucket, tags) => {
    return (tags ?? []).filter(tag => (tag.bucketsIds != null && tag.bucketsIds.includes(activeBucket.id)) || (tag.classesIds != null && tag.classesIds.includes(activeBucket.classId)));
}

export const getBucketTasks = (activeBucket, tasks) => {
    return (tasks ?? []).filter(task => (task.bucketsIds != null && task.bucketsIds.includes(activeBucket.id)) || (task.classesIds != null && task.classesIds.includes(activeBucket.classId)));
}

export const getBucketFilters = (activeBucket, filters) => {
    return (filters ?? []).filter(filterItem => (filterItem.classId != null && filterItem.classId === activeBucket.classId) || filterItem.classId == null);
}

export const getBucketViews = (activeBucket, views) => {
    if (views != null && activeBucket != null) {
        return views.filter(view => (
            (view.classesIds != null && view.classesIds.includes(activeBucket.classId))
            ||
            (view.bucketsIds != null && view.bucketsIds.includes(activeBucket.id)))
        ).sort((a, b) => {
            return a.name > b.name ? 1 : -1
        });
    } else
        return [];
};

export const getActiveView = (bucketViews, lastActiveViewId) => {
    if (bucketViews != null && bucketViews.length > 0) {
        if (lastActiveViewId != null && bucketViews.find(view => view.id === lastActiveViewId)) {
            return bucketViews.filter(view => view.id === lastActiveViewId)[0];
        } else
            return bucketViews[0];
    } else
        return null;
}

export const getFetchColumns = (tableColumns) => {
    return tableColumns.map(col => ({field: col.source, title: col.title}));
}
