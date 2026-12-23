import React, {useCallback, useEffect, useState} from 'react';
import {ListTab} from './ItemTabs';
import LinkedItems, {linkedCount} from './LinkedItems';
import {getGetOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import {getBaseUrl} from '../../utils/UrlBuilder';

// Where an item of Settings is used: the tab "Used in" of MasterDetail, and the items not used anywhere, which are
// marked in the list (notUsed of MasterDetail).
//
// kinds: [{type: 'View', page: 'views', data: the list or null while it is loading, uses(user, item)}]

const COLUMNS = [{title: 'Type', field: 'type', width: 120}, {title: 'Name', field: 'name'}];

const usersOf = (kinds, item) => kinds.flatMap(({type, page, data, uses}) => (data ?? []).filter(user => uses(user, item))
    // the ids of different types may be the same
    .map(({id, name}) => ({id: `${page}-${id}`, type, page, itemId: id, name})));

const isLoaded = lists => lists.every(list => list != null);

/** The tab with the items that use the chosen one. */
export const usedInTab = kinds => ({
    key: 'usedIn', label: 'Used in', existing: true,
    count: item => usersOf(kinds, item).length,
    render: ({item, editing}) => {
        const users = usersOf(kinds, item);
        return <ListTab>
            <LinkedItems columns={COLUMNS} data={isLoaded(kinds.map(({data}) => data)) ? users : null} ids={users.map(({id}) => id)} editing={false}
                         linkOf={editing ? undefined : ({page, itemId}) => ({page, id: itemId})} emptyText="Not used."/>
        </ListTab>;
    }
});

/** For notUsed of MasterDetail: the text for an item that nothing uses; none before everything is loaded. */
export const notUsedBy = (kinds, text) => item =>
    isLoaded(kinds.map(({data}) => data)) && !kinds.some(({data, uses}) => data.some(user => uses(user, item))) ? text : null;

/** As notUsedBy, of what is available in buckets, chosen or of the chosen classes (views, tasks, tags). */
export const notAvailable = (buckets, classes) => item =>
    isLoaded([buckets, classes]) && linkedCount(buckets, item.bucketsIds) + linkedCount(classes, item.classesIds) === 0
        ? 'Not available in any bucket' : null;

/** An item with properties of its own (columns, filter, task, job) that has the enum in one of them. */
export const hasEnum = (properties, {id}) => (properties ?? []).some(({enumId}) => enumId === id);

const isTag = (value, id) => Array.isArray(value) ? value.some(item => isTag(item, id)) : value === id;

/** The tag in the logic of a filter or in the rules of a job (as TagService.usesTag of the server). */
export const hasTag = (rules, id) => {
    if (rules == null || typeof rules !== 'object')
        return false;
    if (!Array.isArray(rules))
        return Object.values(rules).some(value => hasTag(value, id));
    const ofTag = rules.some(item => item?.var === 'tagId') || (rules.length === 3 && rules[0] === 'tagId');
    return rules.some(item => (ofTag && isTag(item, id)) || hasTag(item, id));
};

/** The jobs, which have no context: [jobs, fetchJobs]. */
export const useJobs = () => {
    const [jobs, setJobs] = useState(null);
    const fetchJobs = useCallback(() => {
        fetch(getBaseUrl('task-schedules'), getGetOptions())
            .then(handleErrors)
            .then(setJobs)
            .catch(error => console.error(error));
    }, []);
    useEffect(() => {
        fetchJobs();
    }, [fetchJobs]);
    return [jobs, fetchJobs];
};
