import {
    hasAdminRole,
    hasMemberRole,
    hasSuperRole,
    isSsoLogin,
    logOut,
    setActiveProjectId,
    setRoles,
    setToken,
    setUsername
} from "../../utils/ConfigurationStorage";
import {getBaseUrl, getContextPath} from "../../utils/UrlBuilder";
import {handleErrors} from "../../utils/FetchHelper";
import {getPostOptions} from "../../utils/MaterialTableHelper";
import {getGivenProjectDataPath} from "../../route/AppRouter";

export const handleSuccessfulLogin = (data, state) => {
    logOut();
    setUsername(data.username);
    if (!!data.token) {
        setToken(data.token);
    }
    // if (data.changePassword != null && data.changePassword === true) {
    //     setToken(data.token);
    //     return {...state, changePassword: true};
    // } else if (data.projects != null) {
    if (data.projects != null) {
        setRoles(data.roles);

        if (hasSuperRole()) {
            setToken(data.token);
        }

        return {...state, projects: data.projects, changePassword: false};
    } else if (data.token != null) {
        setRoles(data.roles);
        setToken(data.token);
        if (hasMemberRole() || hasAdminRole()) {
            setActiveProjectId(data.project.id);
            // ReactGA.initialize('UA-86983600-1');
            // ReactGA.pageview("login-to-project");
            return {...state, projects: null, changePassword: false, projectId: data.project.id};
        } else if (hasSuperRole()) {
            return {...state, projects: null, changePassword: false};
        } else
            throw Error('This user does not have required role to see the project frontend!');
    }
    return null;
};

// Goes to the (other) project without signing in again: the server gives a token for it, if the user has access.
// The page is loaded anew, so nothing of the previous project stays. The returned promise fails with the server's message.
export const openProject = projectId => fetch(getBaseUrl('users/change-project'), getPostOptions({projectId}))
    .then(handleErrors)
    .then(data => {
        setToken(data.token);
        setActiveProjectId(projectId);
        window.location.assign(getContextPath() + getGivenProjectDataPath(projectId));
    });

// After an SSO login the server decides whether to also end the session at the identity provider.
// Returns false when the browser is being redirected there.
export const signOut = () => {
    const ssoLogin = isSsoLogin();
    logOut();
    if (ssoLogin) {
        window.location.assign(getBaseUrl('public/sso/logout'));
        return false;
    }
    return true;
}
