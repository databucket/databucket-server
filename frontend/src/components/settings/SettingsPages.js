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
import BucketsIcon from "../common/BucketSettingsIcon";

// the pages of Settings, in the order of the side panel (that of the setup: each uses those above it), in groups
export const SETTINGS_PAGES = [
    ['teams', 'Teams', TeamsIcon, 'Access'], ['users', 'Users', UsersIcon, 'Access'],
    ['classes', 'Classes', ClassesIcon, 'Data model'], ['icons', 'Icons', IconsIcon, 'Data model'],
    ['enums', 'Enums', EnumsIcon, 'Data model'],
    ['groups', 'Groups', GroupsIcon, 'Buckets'], ['buckets', 'Buckets', BucketsIcon, 'Buckets'], ['tags', 'Tags', TagsIcon, 'Buckets'],
    ['columns', 'Columns', ColumnsIcon, 'Presentation'], ['filters', 'Filters', FiltersIcon, 'Presentation'],
    ['views', 'Views', ViewsIcon, 'Presentation'],
    ['tasks', 'Tasks', TasksIcon, 'Automation'], ['jobs', 'Jobs', JobsIcon, 'Automation'],
    ['activity', 'Activity', ActivityIcon, 'History']];
