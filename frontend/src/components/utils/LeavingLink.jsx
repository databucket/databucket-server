import React from 'react';
import {Link, useNavigate} from 'react-router-dom';
import {whenLeaving} from '../../utils/UnsavedChanges';

/** A link to another page of the application: when there are unsaved changes, the page may ask first (whenLeaving). */
const LeavingLink = React.forwardRef(({to, onClick, ...props}, ref) => {
    const navigate = useNavigate();
    return <Link {...props} ref={ref} to={to} onClick={event => {
        onClick?.(event);
        // in another browser tab: this page stays
        if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
            return;
        event.preventDefault();
        whenLeaving(() => navigate(to));
    }}/>;
});

export default LeavingLink;
