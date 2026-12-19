import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import ClassesContext from "../../context/classes/ClassesContext";
import EnumsContext from "../../context/enums/EnumsContext";
import {getClassMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import PropertiesTable from "../utils/PropertiesTable";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'configuration'];
const DETAILS = [NAME_FIELD, DESCRIPTION_FIELD];
const EMPTY = {name: '', ...getClassMapper()};

const propertyOf = ({title, path, type, enumId, uuid}) => ({title, path, type, enumId, uuid});

export default function ClassesTab() {

    const {classes, fetchClasses, addClass, editClass, removeClass} = useContext(ClassesContext);
    const {enums, fetchEnums} = useContext(EnumsContext);
    useLoaded(classes, fetchClasses);
    useLoaded(enums, fetchEnums);

    const {save, remove, messageBox} = useItemRequests({
        path: 'classes', fields: FIELDS, getMapper: getClassMapper,
        onAdded: addClass, onEdited: editClass, onRemoved: removeClass
    });

    return (
        <>
            <MasterDetail
                title="Classes"
                help="A class describes the properties, with their types, that similar buckets share. Define them once and use them in columns, filters and tasks. Tags, tasks and views assigned to a class are available in all its buckets."
                itemName="class"
                tableKey={getProjectTableKey('settings-classes')}
                data={classes}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="properties"
                split
                tabs={[
                    detailsTab(DETAILS),
                    {
                        key: 'properties', label: 'Properties',
                        count: item => item.configuration.length,
                        render: ({item, editing, change}) =>
                            <PropertiesTable title="" height="100%" readOnly={!editing} data={item.configuration} enums={enums ?? []}
                                             onChange={properties => change({configuration: properties.map(propertyOf)})}/>
                    }
                ]}
                onRefresh={() => {
                    fetchClasses();
                    fetchEnums();
                }}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
