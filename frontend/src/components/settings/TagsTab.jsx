import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import BucketsContext from "../../context/buckets/BucketsContext";
import ClassesContext from "../../context/classes/ClassesContext";
import TagsContext from "../../context/tags/TagsContext";
import {getTagMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import {BUCKET_COLUMNS, linkedTab, NAME_COLUMNS} from "../utils/LinkedItems";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'bucketsIds', 'classesIds'];
const DETAILS = [
    {title: 'Id', field: 'id', editable: false, existing: true, help: 'The id of the tag in the API.'},
    NAME_FIELD,
    DESCRIPTION_FIELD
];
const EMPTY = {name: '', ...getTagMapper()};

export default function TagsTab() {

    const {tags, fetchTags, addTag, editTag, removeTag} = useContext(TagsContext);
    const {buckets, fetchBuckets, notifyBuckets} = useContext(BucketsContext);
    const {classes, fetchClasses} = useContext(ClassesContext);
    useLoaded(tags, fetchTags);
    useLoaded(buckets, fetchBuckets);
    useLoaded(classes, fetchClasses);

    const {save, remove, messageBox} = useItemRequests({
        path: 'tags', fields: FIELDS, getMapper: getTagMapper,
        onAdded: tag => {
            addTag(tag);
            notifyBuckets('TAG', tag.id, tag.bucketsIds);
        },
        onEdited: tag => {
            editTag(tag);
            notifyBuckets('TAG', tag.id, tag.bucketsIds);
        },
        onRemoved: id => {
            removeTag(id);
            notifyBuckets('TAG', id, []);
        }
    });

    return (
        <>
            <MasterDetail
                title="Tags"
                help="A tag marks data rows, for example as active, used or to be removed. Rows are then easy to find by their tag, and tasks can set it. Filtering by a tag is faster than by a property."
                itemName="tag"
                tableKey={getProjectTableKey('settings-tags')}
                data={tags}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="availableIn"
                split={['details', 'availableIn']}
                combine={[{key: 'availableIn', label: 'Available in', keys: ['classesIds', 'bucketsIds']}]}
                tabs={[
                    detailsTab(DETAILS),
                    linkedTab({field: 'bucketsIds', label: 'Buckets', columns: BUCKET_COLUMNS, data: buckets,
                        hint: 'The tag can be used in these buckets.', emptyText: 'No buckets chosen.'}),
                    linkedTab({field: 'classesIds', label: 'Classes', columns: NAME_COLUMNS, data: classes,
                        hint: 'The tag can be used in every bucket of these classes.', emptyText: 'No classes chosen.'})
                ]}
                onRefresh={() => [fetchTags, fetchBuckets, fetchClasses].forEach(read => read())}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
