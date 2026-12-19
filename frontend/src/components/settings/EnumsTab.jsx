import React, {useContext} from "react";
import {getProjectTableKey} from "../../utils/ConfigurationStorage";
import EnumsContext from "../../context/enums/EnumsContext";
import {getEnumMapper} from "../../utils/NullValueMappers";
import MasterDetail from "../utils/MasterDetail";
import EnumItems, {enumProblem} from "../utils/EnumItems";
import {DESCRIPTION_FIELD, detailsTab, NAME_FIELD} from "../utils/ItemTabs";
import useItemRequests from "../utils/useItemRequests";
import useLoaded from "../utils/useLoaded";

const FIELDS = ['name', 'description', 'iconsEnabled', 'items'];
const DETAILS = [
    NAME_FIELD,
    DESCRIPTION_FIELD,
    {title: 'Icons enabled', field: 'iconsEnabled', type: 'boolean', help: 'Every item has an icon.'}
];
const EMPTY = {name: '', iconsEnabled: false, ...getEnumMapper()};

export default function EnumsTab() {

    const {enums, fetchEnums, addEnum, editEnum, removeEnum} = useContext(EnumsContext);
    useLoaded(enums, fetchEnums);

    const {save, remove, messageBox} = useItemRequests({
        path: 'enums', fields: FIELDS, getMapper: getEnumMapper,
        onAdded: addEnum, onEdited: editEnum, onRemoved: removeEnum
    });

    return (
        <>
            <MasterDetail
                title="Enums"
                help="An enum is the list of the values a property can have, each with a text or an icon to show. In the data the value is chosen from the list instead of being typed."
                itemName="enum"
                tableKey={getProjectTableKey('settings-enums')}
                data={enums}
                emptyItem={EMPTY}
                fields={FIELDS}
                infoTab="items"
                split
                tabs={[
                    detailsTab(DETAILS),
                    {
                        key: 'items', label: 'Items',
                        count: item => item.items.length,
                        problem: enumProblem,
                        render: ({item, editing, change}) =>
                            <EnumItems items={item.items} iconsEnabled={item.iconsEnabled === true} readOnly={!editing}
                                       onChange={items => change({items})}/>
                    }
                ]}
                onRefresh={fetchEnums}
                onSave={save}
                onDelete={remove}
            />
            {messageBox}
        </>
    );
}
