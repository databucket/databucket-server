import {createContext} from 'react';

// Tells the panel around a list (MasterDetail) that one of its rows is being edited: report(true / false).
export const EditedRowContext = createContext(null);
