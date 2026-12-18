import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Typography} from '@mui/material';
import {debounce} from './Debouncer';
import {getPostOptions} from '../../utils/TableHelper';
import {handleErrors} from '../../utils/FetchHelper';
import {getDataReserveUrl, getDataUrl} from '../../utils/UrlBuilder';

/**
 * The number of the data rows that match the rules of an open dialog, read again a second after the last change of the
 * rules. null = not known yet: the dialog was just opened, or another number is asked for (freeOnly: only the rows that
 * can be reserved).
 * Returns [count, refresh]; refresh: after the data has changed.
 */
export const useMatchingCount = ({open, bucket, logic, freeOnly = false, onError}) => {
    const [count, setCount] = useState(null);
    // the answers may come in another order than the requests: only the one of the current rules counts
    const version = useRef(0);

    const request = useMemo(() => debounce(({open, bucket, logic, freeOnly, onError, requested}) => {
        if (!open)
            return;
        const isCurrent = () => requested === version.current;
        (freeOnly
            ? fetch(getDataReserveUrl(bucket, 0, false), getPostOptions({logic}))
            : fetch(getDataUrl(bucket) + '/get?limit=0', getPostOptions({logic})))
            .then(handleErrors)
            .then(result => isCurrent() && setCount(freeOnly ? result.available : result.total))
            .catch(error => {
                if (isCurrent()) {
                    setCount(null);
                    onError(error);
                }
            });
    }, 1000), []);

    const refresh = () => {
        version.current += 1;
        request({open, bucket, logic, freeOnly, onError, requested: version.current});
    };

    useEffect(() => {
        setCount(null);
    }, [open, freeOnly]);

    useEffect(() => {
        refresh();
    }, [open, logic, freeOnly]);

    return [count, refresh];
};

export const MatchingCount = ({count, freeOnly = false}) => count == null ? null :
    <Typography color={'primary'}>
        {`${count} ${freeOnly ? 'free ' : ''}data ${count === 1 ? 'row matches' : 'rows match'} the rules`}
    </Typography>;
