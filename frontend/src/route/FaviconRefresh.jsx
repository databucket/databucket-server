import { useEffect } from "react";
import { useLocation } from "react-router-dom";

// Firefox gives a page the icon of its <link rel="icon"> only for the address it was loaded at. The app changes the
// address itself (/ -> /login, a project...), so a bookmark of such an address got no icon: Firefox then looks for
// /favicon.ico at the root of the server, which isn't Databucket's under a context path (/test/favicon.ico is).
// Putting the icon links in again after each change of the address gives the icon to the address shown.
export default function FaviconRefresh() {
    const { pathname } = useLocation();

    useEffect(() => {
        document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(link => {
            link.replaceWith(link.cloneNode());
        });
    }, [pathname]);

    return null;
}
