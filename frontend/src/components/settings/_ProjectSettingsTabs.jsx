import React from 'react';
import {Route, Routes, useLocation} from "react-router-dom";
import {
    AccountTree as GroupsIcon,
    Category as ClassesIcon,
    EventRepeat as JobsIcon,
    FilterAlt as FiltersIcon,
    FormatListBulleted as EnumsIcon,
    Groups as TeamsIcon,
    History as ActivityIcon,
    Image as IconsIcon,
    LocalOffer as TagsIcon,
    Person as UsersIcon,
    PlaylistPlay as TasksIcon,
    ViewColumn as ColumnsIcon,
    ViewQuilt as ViewsIcon
} from "@mui/icons-material";
import {getProjectSettingsPath} from "../../route/AppRouter";
import {
    getLastSettingsPageName,
    setLastSettingsPageName,
    setPathname
} from "../../utils/ConfigurationStorage";
import NotFoundPage from "../NotFoundPage";
import GroupsTab from "./GroupsTab";
import ClassesTab from "./ClassesTab";
import BucketsTab from "./BucketsTab";
import TagsTab from "./TagsTab";
import ColumnsTab from "./ColumnsTab";
import EnumsTab from "./EnumsTab";
import FiltersTab from "./FiltersTab";
import ViewsTab from "./ViewsTab";
import TasksTab from "./TasksTab";
import JobsTab from "./JobsTab";
import ActivityTab from "./ActivityTab";
import SvgTab from "./SvgTab";
import RolesProvider from "../../context/roles/RolesProvider";
import GroupsProvider from "../../context/groups/GroupsProvider";
import BucketsProvider from "../../context/buckets/BucketsProvider";
import UsersProvider from "../../context/users/UsersProvider";
import ClassesProvider from "../../context/classes/ClassesProvider";
import TagsProvider from "../../context/tags/TagsProvider";
import ColumnsProvider from "../../context/columns/ColumnsProvider";
import EnumsProvider from "../../context/enums/EnumsProvider";
import FiltersProvider from "../../context/filters/FiltersProvider";
import TasksProvider from "../../context/tasks/TasksProvider";
import EventsProvider from "../../context/events/EventsProvider";
import ViewsProvider from "../../context/views/ViewsProvider";
import TeamsProvider from "../../context/teams/TeamsProvider";
import SvgProvider from "../../context/svgs/SvgProvider";
import TeamsTab from "./TeamsTab";
import UsersTab from "./UsersTab";
import AreaShell from "../common/AreaShell";
import BucketsIcon from "../common/BucketSettingsIcon";

// the pages of Settings, in the order of the side panel (that of the setup: each uses those above it), in groups
const PAGES = [
    ['teams', 'Teams', TeamsIcon, 'Access'], ['users', 'Users', UsersIcon, 'Access'],
    ['classes', 'Classes', ClassesIcon, 'Data model'], ['icons', 'Icons', IconsIcon, 'Data model'],
    ['enums', 'Enums', EnumsIcon, 'Data model'],
    ['groups', 'Groups', GroupsIcon, 'Buckets'], ['buckets', 'Buckets', BucketsIcon, 'Buckets'], ['tags', 'Tags', TagsIcon, 'Buckets'],
    ['columns', 'Columns', ColumnsIcon, 'Presentation'], ['filters', 'Filters', FiltersIcon, 'Presentation'],
    ['views', 'Views', ViewsIcon, 'Presentation'],
    ['tasks', 'Tasks', TasksIcon, 'Automation'], ['jobs', 'Jobs', JobsIcon, 'Automation'],
    ['activity', 'Activity', ActivityIcon, 'History']];

export default function _ProjectSettingsTabs() {
    const location = useLocation();

    const tabs = PAGES.map(([value]) => value);

    const getTabsValue = (pathname) => {
        // the page: the part after /settings/ (an id of the chosen item may follow it)
        const parts = pathname.split("/");
        let value = parts[parts.indexOf("settings") + 1];
        let tabName = tabs[0];

        if (tabs.includes(value)) {
            setLastSettingsPageName(value);
            tabName = value;
        } else if (tabs.includes(getLastSettingsPageName())) {
            tabName = getLastSettingsPageName();
        }
        return tabName;
    }

    setPathname(null); // clear path

    return (
        <AreaShell area="settings" title="Settings" value={getTabsValue(location.pathname)}
                   pages={PAGES.map(([value, label, icon, group]) => ({value, label, icon, group, to: `${getProjectSettingsPath()}/${value}`}))}>
                <RolesProvider><GroupsProvider><BucketsProvider><UsersProvider><ClassesProvider>
                    <TagsProvider><ColumnsProvider> <EnumsProvider> <FiltersProvider> <TasksProvider>
                        <EventsProvider><ViewsProvider> <TeamsProvider> <SvgProvider>
                            <Routes>
                                <Route path="teams/:itemId?" element={<TeamsTab />} />
                                <Route path="users/:itemId?" element={<UsersTab />} />
                                <Route path="classes/:itemId?" element={<ClassesTab />} />
                                <Route path="icons/:itemId?" element={<SvgTab />} />
                                <Route path="enums/:itemId?" element={<EnumsTab />} />
                                <Route path="groups/:itemId?" element={<GroupsTab />} />
                                <Route path="buckets/:itemId?" element={<BucketsTab />} />
                                <Route path="tags/:itemId?" element={<TagsTab />} />
                                <Route path="columns/:itemId?" element={<ColumnsTab />} />
                                <Route path="filters/:itemId?" element={<FiltersTab />} />
                                <Route path="views/:itemId?" element={<ViewsTab />} />
                                <Route path="tasks/:itemId?" element={<TasksTab />} />
                                <Route path="jobs/:itemId?" element={<JobsTab />} />
                                <Route path="activity" element={<ActivityTab />} />
                                <Route path="*" element={<NotFoundPage />} />
                            </Routes>
                        </SvgProvider>
                        </TeamsProvider> </ViewsProvider> </EventsProvider>
                    </TasksProvider> </FiltersProvider> </EnumsProvider>
                    </ColumnsProvider> </TagsProvider> </ClassesProvider> </UsersProvider>
                </BucketsProvider> </GroupsProvider> </RolesProvider>
        </AreaShell>
    );
}
