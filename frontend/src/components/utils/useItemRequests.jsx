import React, {useState} from 'react';
import {getDeleteOptions, getPostOptions, getPutOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import {convertNullValuesInObject} from '../../utils/JsonHelper';
import {getBaseUrl} from '../../utils/UrlBuilder';
import {MessageBox} from './MessageBox';

/**
 * The requests of a page of Settings (MasterDetail): save (POST a new item, PUT a changed one), remove, duplicate.
 * A refused one shows why and stays refused for the page, so that the draft isn't closed.
 *
 * path: of the endpoint; fields: those that are sent (as of MasterDetail); getMapper: values for the null ones;
 * create(payload): its own request of a new item (rejected with nothing: the user has given it up); onAdded, onEdited(item),
 * onRemoved(id): keep the loaded lists up to date. messageBox goes into the page.
 */
export default function useItemRequests({path, fields, getMapper = () => ({}), create, onAdded, onEdited, onRemoved}) {

    const [message, setMessage] = useState({open: false, severity: 'error', title: '', message: ''});

    const showMessage = (severity, title, text) => setMessage({open: true, severity, title, message: text});

    const refused = error => {
        if (error == null)
            return Promise.reject();
        const used = typeof error === 'string' && error.includes('already used by items');
        showMessage(used ? 'warning' : 'error', used ? 'Item can not be removed' : 'Error',
            typeof error === 'string' ? error : String(error?.message ?? error));
        return Promise.reject();
    };

    const send = (url, options) => fetch(getBaseUrl(url), options).then(handleErrors);

    const payloadOf = item => Object.fromEntries(fields.map(field => field.field ?? field).map(field => [field, item[field]]));

    const add = payload => (create != null ? create(payload) : send(path, getPostOptions(payload))).then(result => {
        const added = convertNullValuesInObject(result, getMapper());
        onAdded(added);
        return added;
    });

    const save = (draft, original) => (original == null
        ? add(payloadOf(draft))
        : send(path, getPutOptions({id: draft.id, ...payloadOf(draft)})).then(result => {
            const edited = convertNullValuesInObject(result, getMapper());
            onEdited(edited);
            return edited;
        })).catch(refused);

    return {
        save,
        duplicate: item => add(payloadOf(item)).catch(refused),
        remove: ({id}) => send(`${path}/${id}`, getDeleteOptions()).then(() => onRemoved(id)).catch(refused),
        refused,
        showMessage,
        messageBox: <MessageBox config={message} onClose={() => setMessage({...message, open: false})}/>
    };
}
