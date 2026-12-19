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
import BucketsIcon from "../common/BucketsIcon";

// the pages of Settings, in the order of the side panel
const PAGES = [['teams', 'Teams', TeamsIcon], ['users', 'Users', UsersIcon], ['classes', 'Classes', ClassesIcon],
    ['icons', 'Icons', IconsIcon], ['enums', 'Enums', EnumsIcon], ['groups', 'Groups', GroupsIcon],
    ['buckets', 'Buckets', BucketsIcon], ['tags', 'Tags', TagsIcon], ['columns', 'Columns', ColumnsIcon],
    ['filters', 'Filters', FiltersIcon], ['views', 'Views', ViewsIcon], ['tasks', 'Tasks', TasksIcon],
    ['jobs', 'Jobs', JobsIcon], ['activity', 'Activity', ActivityIcon]];

export default function _ProjectSettingsTabs() {
    const location = useLocation();

    const tabs = PAGES.map(([value]) => value);

    const getTabsValue = (pathname) => {
        let value = pathname.split("/").pop();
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
                   pages={PAGES.map(([value, label, icon]) => ({value, label, icon, to: `${getProjectSettingsPath()}/${value}`}))}>
                <RolesProvider><GroupsProvider><BucketsProvider><UsersProvider><ClassesProvider>
                    <TagsProvider><ColumnsProvider> <EnumsProvider> <FiltersProvider> <TasksProvider>
                        <EventsProvider><ViewsProvider> <TeamsProvider> <SvgProvider>
                            <Routes>
                                <Route path="teams" element={<TeamsTab />} />
                                <Route path="users" element={<UsersTab />} />
                                <Route path="classes" element={<ClassesTab />} />
                                <Route path="icons" element={<SvgTab />} />
                                <Route path="enums" element={<EnumsTab />} />
                                <Route path="groups" element={<GroupsTab />} />
                                <Route path="buckets" element={<BucketsTab />} />
                                <Route path="tags" element={<TagsTab />} />
                                <Route path="columns" element={<ColumnsTab />} />
                                <Route path="filters" element={<FiltersTab />} />
                                <Route path="views" element={<ViewsTab />} />
                                <Route path="tasks" element={<TasksTab />} />
                                <Route path="jobs" element={<JobsTab />} />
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
