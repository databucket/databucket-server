import React, {useContext} from "react";
import {ViewStream as DuplicateIcon} from "@mui/icons-material";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import {getClassById} from "../../utils/JsonHelper";
import ColumnsContext from "../../context/columns/ColumnsContext";
import ClassesContext from "../../context/classes/ClassesContext";
import ViewsContext from "../../context/views/ViewsContext";
import MasterDetail from "../utils/MasterDetail";
import {notUsedBy, usedInTab} from "../utils/Usage";
import ColumnsTable from "../utils/ColumnsTable";
import {toOptions} from "../utils/DetailFields";
import {DESCRIPTION_FIELD, detailsTab, ListTab, NAME_FIELD, OwnProperties, propertiesCount, useProperties} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'classId', 'configuration'];
const getMapper = () => ({description: '', configuration: {properties: [], columns: []}, classId: 'none'});
const EMPTY = {name: '', ...getMapper()};

const columnsOf = item => item.configuration.columns ?? [];

const ColumnList = ({item, dataClass, editing, change}) => {
    const properties = useProperties(item.configuration.properties, dataClass);
    return <ListTab>
        <ColumnsTable title="" height="100%" readOnly={!editing} columns={columnsOf(item)} properties={properties}
                      // with the properties of the class, which the columns refer to
                      onChange={columns => change({configuration: {...item.configuration, properties, columns}})}/>
    </ListTab>;
};

export default function ColumnsTab() {

    const {classes, fetchClasses} = useContext(ClassesContext);
    const {columns, fetchColumns, addColumns, editColumns, removeColumns} = useContext(ColumnsContext);
    useLoaded(classes, fetchClasses);
    const {views, fetchViews} = useContext(ViewsContext);
    useLoaded(columns, fetchColumns);
    useLoaded(views, fetchViews);

    const {save, remove, duplicate, messageBox} = useItemRequests({
        path: 'columns', fields: FIELDS, getMapper,
        onAdded: addColumns, onEdited: editColumns, onRemoved: removeColumns
    });

    const details = [
        NAME_FIELD,
        DESCRIPTION_FIELD,
        {title: 'Class', field: 'classId', type: 'select', emptyValue: 'none', options: toOptions(classes), page: 'classes',
            help: 'The class whose properties can be chosen for the columns.'}
    ];
    const usedBy = [{type: 'View', page: 'views', data: views, uses: (view, {id}) => view.columnsId === id}];
    const classOf = item => getClassById(classes, item.classId);

    return (
        <>
            <MasterDetail
                title="Columns"
                help="A columns definition says which properties the data table shows as columns, in what order, and whether they can be edited, sorted and filtered. Every view needs one."
                itemName="columns definition"
                tableKey={getProjectTableKey('settings-columns')}
                data={columns}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="columns"
                notUsed={notUsedBy(usedBy, 'Not used in any view')}
                split={['details', 'columns']}
                tabs={[
                    detailsTab(details),
                    {
                        key: 'columns', label: 'Columns',
                        count: item => columnsOf(item).length,
                        render: props => <ColumnList {...props} dataClass={classOf(props.item)}/>
                    },
                    usedInTab(usedBy),
                    {
                        key: 'properties', label: 'Properties',
                        count: item => propertiesCount(item.configuration.properties, classOf(item)),
                        render: ({item, editing, change}) =>
                            <OwnProperties properties={item.configuration.properties} dataClass={classOf(item)} editing={editing}
                                           used={columnsOf(item).map(({uuid}) => uuid)}
                                           onChange={properties => change({configuration: {...item.configuration, properties}})}/>
                    }
                ]}
                rowActions={[{title: 'Duplicate', icon: DuplicateIcon, inList: true, onClick: duplicate}]}
                onRefresh={() => {
                    fetchColumns();
                    fetchClasses();
                    fetchViews();
                }}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
