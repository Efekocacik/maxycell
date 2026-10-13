/**
 * Opening animation settings shared by the layout (inline boot script) and the loader component.
 * No React in this file: the layout is a server component and imports it.
 */
export const INTRO_KEY = "mxc_intro";
export const INTRO_DONE_EVENT = "mxc:intro-done";

/**
 * Runs in <head> before the first paint, so the page never flashes before the loader covers it.
 * The intro plays on the home page once per browser session. It never plays for reduced-motion users,
 * automation (tests, crawlers that set navigator.webdriver) or when the address has ?intro=0.
 * ?intro=1 forces it. A timer removes the scroll lock even if the app bundle never loads.
 * It also marks the home page as dark (html[data-tone="dark"]) so the header is already white on the dark hero at
 * first paint; the hero takes over from there and flips it to light as the page turns white.
 */
export const INTRO_BOOT = `(function(){try{var d=document.documentElement,s=location.search;if(location.pathname!=="/")return;if(!matchMedia("(prefers-reduced-motion: reduce)").matches)d.setAttribute("data-tone","dark");if(/[?&]intro=0/.test(s))return;var f=/[?&]intro=1/.test(s);if(!f&&(sessionStorage.getItem("${INTRO_KEY}")||navigator.webdriver||matchMedia("(prefers-reduced-motion: reduce)").matches))return;d.setAttribute("data-intro","1");setTimeout(function(){d.removeAttribute("data-intro")},7000)}catch(e){}})()`;
