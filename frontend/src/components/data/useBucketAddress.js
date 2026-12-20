import {useContext, useEffect, useRef} from 'react';
import {useParams} from 'react-router-dom';
import AccessContext from '../../context/access/AccessContext';

// the address of the data with the active bucket: /project/15911/bucket/dev-scheduler (and the context path before it)
export const bucketAddress = (path, bucket) => {
    const project = path.replace(/(\/project\/[^/]+).*$/, '$1');
    return bucket != null ? `${project}/bucket/${encodeURIComponent(bucket.name)}` : project;
};

/**
 * The active bucket in the address: a link or a reload with /bucket/<name> opens that bucket (as a tab, once the buckets
 * are read; a name the user has no access to is left), and the address follows the active bucket. Written without the
 * router, which would draw the whole page again.
 */
export default function useBucketAddress() {
    const {bucketName} = useParams();
    const {buckets, activeBucket, addTab} = useContext(AccessContext);
    // the bucket of the address is opened only once, the user changes it then
    const opened = useRef(false);

    useEffect(() => {
        if (opened.current || buckets == null)
            return;
        opened.current = true;
        const bucket = bucketName != null ? buckets.find(({name}) => name === bucketName) : null;
        if (bucket != null && bucket.id !== activeBucket?.id)
            addTab(bucket);
    }, [buckets]);

    useEffect(() => {
        // until the bucket of the address is opened, the address stays
        if (!opened.current || buckets == null)
            return;
        const path = window.location.pathname;
        const wanted = bucketAddress(path, activeBucket);
        // the address of a row of this bucket (/data/5) stays
        if (path !== wanted && !path.startsWith(`${wanted}/`))
            window.history.replaceState(window.history.state, '', wanted + window.location.search);
    }, [buckets, activeBucket?.id]);
}
