import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

// after a change of the address: long enough for Firefox to load the icon for the address before
const REFRESH_DELAY = 1000;

// Firefox gives a page the icon of its <link rel="icon"> only for the address it was loaded at. The app changes the
// address itself (/ -> /login, a project...), so a bookmark of such an address got no icon: Firefox then looks for
// /favicon.ico at the root of the server, which isn't Databucket's under a context path (/test/favicon.ico is).
// Putting the icon links in again after each change of the address gives the icon to the address shown.
// The address the page was loaded at keeps the links of index.html until their icon is loaded: Firefox gives that icon
// also to a bookmark that redirected to it (/test -> /test/); links put in again at once would take it away.
export default function FaviconRefresh() {
    const { pathname } = useLocation();
    const first = useRef(true);

    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        const timer = setTimeout(() => {
            document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(link => {
                link.replaceWith(link.cloneNode());
            });
        }, REFRESH_DELAY);
        return () => clearTimeout(timer);
    }, [pathname]);

    return null;
}
