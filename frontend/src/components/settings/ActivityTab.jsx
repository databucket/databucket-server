import React from 'react';
import AuditTable from "../utils/AuditTable";

/** Settings > Activity: the changes of the settings of the signed-in project (ADMIN). */
export default function ActivityTab() {
    // the whole screen, like the tables of the other tabs
    return <AuditTable endpoint='activity' title='Activity' height='100vh'/>;
}
