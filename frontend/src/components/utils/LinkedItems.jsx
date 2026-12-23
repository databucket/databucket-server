import React, {useMemo} from 'react';
import {Box, Typography} from '@mui/material';
import SelectGrid from './SelectGrid';
import DetailFields from './DetailFields';
import {ListTab} from './ItemTabs';
import StyledIcon from './StyledIcon';
import OpenItemLink from './OpenItemLink';
import {OPEN_LINK} from './SelectGrid';
import {getUserIcon} from '../../utils/TableHelper';
import {getRolesNames} from '../../utils/JsonHelper';

// What is linked to the chosen item of MasterDetail: buckets, classes, groups, users, teams.

const NO_ITEMS = [];

const ICON = {sorting: false, searchable: false, width: 50};

export const NAME_COLUMNS = [{title: 'Name', field: 'name'}, {title: 'Description', field: 'description'}];

export const BUCKET_COLUMNS = [
    {...ICON, field: 'icon', render: ({icon}) => icon != null &&
        // StyledIcon has a margin: in the cell it would not fit
        <Box component="span" sx={{display: 'inline-flex', verticalAlign: 'middle', width: 24}}>
            <StyledIcon iconName={icon.name} iconColor={icon.color} iconSvg={icon.svg}/>
        </Box>},
    ...NAME_COLUMNS
];

export const GROUP_COLUMNS = [{title: 'Short name', field: 'shortName'}, ...NAME_COLUMNS];

export const USER_ICON_COLUMN = {...ICON, field: 'enabled', render: getUserIcon};

export const getUserColumns = roles => [
    USER_ICON_COLUMN,
    {title: 'Name', field: 'username'},
    {title: 'Role', field: 'rolesIds', sorting: false, render: user => getRolesNames(roles, user.rolesIds)}
];

// the link to the item in its row
const openColumn = linkOf => ({
    ...ICON, field: '__open',
    render: item => <OpenItemLink className={OPEN_LINK} {...linkOf(item)} name={item.name ?? item.username}/>
});

/** How many of the linked items are in the list (a user may have left the project). */
export const linkedCount = (data, ids) => {
    const linked = new Set(ids);
    return (data ?? NO_ITEMS).filter(({id}) => linked.has(id)).length;
};

/**
 * Only the linked items are shown; when edited, all of them with checkboxes, those linked so far at the top.
 * page: where the items are opened from their rows when only shown (see OpenItemLink); linkOf(item): {page, id}, when they
 * are of different pages; title: may be left out; columns: as of SettingsGrid; data: all the items that may be linked.
 */
export default function LinkedItems({title, page, linkOf = page != null ? ({id}) => ({page, id}) : undefined, columns, data, ids, originalIds, editing, onChange, emptyText}) {
    const shown = useMemo(() => {
        const linked = new Set(ids);
        return (data ?? NO_ITEMS).filter(({id}) => editing || linked.has(id));
    }, [data, ids, editing]);

    return <SelectGrid
        title={title}
        columns={linkOf != null && !editing ? [...columns, openColumn(linkOf)] : columns}
        data={shown}
        height="100%"
        fullPages
        selectable={editing}
        multiple
        selectedIds={ids ?? NO_ITEMS}
        firstIds={editing ? originalIds ?? NO_ITEMS : undefined}
        onSelect={(changedIds, checked) => {
            const next = new Set(ids);
            changedIds.forEach(id => checked ? next.add(id) : next.delete(id));
            onChange([...next]);
        }}
        emptyText={data == null ? '' : emptyText}
    />;
}

/** A tab of MasterDetail with the items linked by the field (a list of ids). hint: what the link means, over the table. */
export const linkedTab = ({field, label, page, columns, data, hint, emptyText}) => ({
    key: field, label,
    count: item => linkedCount(data, item[field]),
    render: ({item, original, editing, change}) => <ListTab hint={hint}>
        <LinkedItems page={page} columns={columns} data={data} ids={item[field]} originalIds={original?.[field]} editing={editing}
                     onChange={ids => change({[field]: ids})} emptyText={emptyText}/>
    </ListTab>
});

const ROLES = ['ADMIN', 'MEMBER'];
const BOX = {flex: 1, minWidth: 0, minHeight: {xs: 240, lg: 0}};

/**
 * The tab of who has access (buckets, groups, views): the users of the list, and those with the role in the teams.
 * The two ways are next to each other, as they work together.
 */
function AccessPanel({item, original, editing, change, users, roles, teams}) {
    const userColumns = useMemo(() => getUserColumns(roles), [roles]);
    const roleField = {
        title: 'Role', field: 'roleId', type: 'select', emptyValue: 0,
        options: (roles ?? NO_ITEMS).filter(({name}) => ROLES.includes(name)).map(({id, name}) => ({value: id, text: `${name} or higher`}))
    };
    return (
        <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
            <Box sx={{flexShrink: 0, '& > form': {pb: 1}}}>
                <DetailFields fields={[roleField]} item={{roleId: item.roleId}} editing={editing} original={original}
                              change={change} errors={{}} save={() => undefined} cancel={() => undefined}/>
                <Typography variant="body2" color="text.secondary" sx={{px: 3, pb: 2}}>
                    The chosen users have access, and everyone with the role who is in one of the teams. Only a role: all with it. Only
                    teams: all their members.
                </Typography>
            </Box>
            <Box sx={{flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: {xs: 'column', lg: 'row'}, borderTop: 1, borderColor: 'divider'}}>
                <Box role="group" aria-label="Users" sx={{...BOX, borderRight: {lg: 1}, borderColor: {lg: 'divider'}}}>
                    <LinkedItems title={`Users (${linkedCount(users, item.usersIds)})`} page="users" columns={userColumns} data={users}
                                 ids={item.usersIds} originalIds={original?.usersIds} editing={editing}
                                 onChange={usersIds => change({usersIds})} emptyText="No users chosen."/>
                </Box>
                <Box role="group" aria-label="Teams" sx={BOX}>
                    <LinkedItems title={`Teams (${linkedCount(teams, item.teamsIds)})`} page="teams" columns={NAME_COLUMNS} data={teams}
                                 ids={item.teamsIds} originalIds={original?.teamsIds} editing={editing}
                                 onChange={teamsIds => change({teamsIds})} emptyText="No teams chosen."/>
                </Box>
            </Box>
        </Box>
    );
}

export const accessTab = ({users, roles, teams}) => ({
    key: 'access', label: 'Access',
    render: props => <AccessPanel {...props} users={users} roles={roles} teams={teams}/>
});
