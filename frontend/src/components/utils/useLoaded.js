import {useEffect} from 'react';

/** Reads a list of a context when it isn't there yet (null). */
export default function useLoaded(list, fetchList) {
    useEffect(() => {
        if (list == null)
            fetchList();
    }, [list]);
}
