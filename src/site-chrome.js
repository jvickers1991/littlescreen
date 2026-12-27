import { SIGNUP_HTML } from "./newsletter.js";
import { regionPicker, usOfferBar, REGION_SCRIPT } from "./region.js";

// ─────────────────────────────────────────────────────────────────────────────
// One header, one mobile tab bar and one set of head tags for every page.
//
// The Worker runs every HTML response (static pages in public/ and the pages
// it renders itself) through applySiteChrome(), which swaps each page's own
// <header> and tab bar for these and adds the theme, fonts and favicons.
// Four destinations only: Search, Browse (films and TV), In cinemas, How we score.
// ─────────────────────────────────────────────────────────────────────────────

const NAV = [
  ["/", "Search"],
  ["/films", "Browse"],
  ["/cinema", "In cinemas"],
  ["/how-we-score", "How we score"],
];

function currentNav(pathname) {
  const p = pathname.replace(/\.html$/, "").replace(/\/+$/, "") || "/";
  if (p === "/" || p === "/index") return "/";
  if (p === "/films" || p === "/top10" || p === "/tv" || p.startsWith("/film/") || p.startsWith("/tv/") || /^\/(calm|not-scary|too-scary|films-for|overstimulating)/.test(p)) return "/films";
  if (p === "/cinema") return "/cinema";
  if (p === "/how-we-score" || p === "/stimulation" || p === "/about") return "/how-we-score";
  return "";
}

export function siteHeader(pathname, region = "uk") {
  const cur = currentNav(pathname);
  return `<header class="ls-header">
  <a class="ls-logo" href="/" aria-label="Little Screen home"><img src="/brand/logo.svg" alt="Little Screen" width="133" height="34"></a>
  <nav class="ls-nav" aria-label="Main">${NAV.map(([href, label]) => `<a href="${href}"${href === cur ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
  ${regionPicker(region)}
  <a class="ls-list" href="/?list=1" id="lsHeaderList">My list <span class="ls-list-count" id="watchlistCount"></span></a>
</header>`;
}

// Simple line icons (no emoji).
const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  films:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/></svg>',
  cinema: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 18v2M16 18v2"/></svg>',
  how:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
  list:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
};

export function siteTabbar(pathname) {
  const cur = currentNav(pathname);
  const item = (href, icon, label) => `<a href="${href}" data-tab="${href}"${href === cur ? ' aria-current="page"' : ""}>${ICON[icon]}${label}</a>`;
  return `<nav class="ls-tabbar" aria-label="Main">
  ${item("/", "search", "Search")}${item("/films", "films", "Browse")}${item("/cinema", "cinema", "Cinemas")}${item("/how-we-score", "how", "Scores")}
  <a href="/?list=1" data-tab="list" id="lsTabList">${ICON.list}My list<span class="ls-count" id="lsTabCount"></span></a>
</nav>`;
}

const FONTS = "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght,SOFT,WONK@9..144,400..700,100,0&family=Nunito:wght@400;500;600;700&display=swap";

export const HEAD_TAGS = `<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#FBF5EA">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">`;

// Runs after the page's own <style> blocks so the theme wins.
const THEME_LINK = '<link rel="stylesheet" href="/theme.css">';

// Keeps the list count in the header and tab bar in step, and opens the list
// in place on the homepage.
const CHROME_SCRIPT = `<script>
(function(){
  try{ var n=JSON.parse(localStorage.getItem('ls_watchlist')||'[]').length;
    ['watchlistCount','lsTabCount'].forEach(function(id){var c=document.getElementById(id);if(c&&n){c.textContent=n;c.classList.add('has');}}); }catch(e){}
  if((location.pathname==='/'||location.pathname==='/index.html')&&typeof openWatchlist==='function'){
    ['lsHeaderList','lsTabList'].forEach(function(id){var l=document.getElementById(id);if(l)l.addEventListener('click',function(e){e.preventDefault();openWatchlist();});});
  }
})();
</script>`;

// Quiet support link added to every page's footer (or a small footer where a
// page has none).
const SUPPORT_LINK = `<a class="ls-support" href="https://buymeacoffee.com/littlescreen" target="_blank" rel="noopener" style="color:inherit">Support Little Screen ☕</a>`;

// opts.signup: add the weekly email signup box above the footer (only once the
// Buttondown key is set; see src/newsletter.js). Never on error pages.
// opts.search: search box HTML to go under the header (src/search-box.js).
// opts.region: "uk" or "us"; opts.offerUs: show the one-tap US offer (src/region.js).
export function applySiteChrome(response, pathname, opts = {}) {
  if (!(response.headers.get("Content-Type") || "").includes("text/html")) return response;
  if (pathname.startsWith("/admin")) return response;
  const region = opts.region || "uk";
  const signup = Boolean(opts.signup) && response.status < 400 ? SIGNUP_HTML : "";
  let headerDone = false, tabDone = false, footerDone = false;
  return new HTMLRewriter()
    // Drop the old per-page font links and favicons; ours go in below.
    .on('link[href*="fonts.googleapis.com/css"]', { element(el) { el.remove(); } })
    .on('link[rel="icon"], link[rel="apple-touch-icon"], meta[name="theme-color"]', { element(el) { el.remove(); } })
    .on("html", { element(el) { el.setAttribute("data-region", region); } })
    .on("head", { element(el) { el.prepend(HEAD_TAGS, { html: true }); el.append(THEME_LINK, { html: true }); } })
    .on("body > header, header.ls-header", { element(el) {
      if (headerDone) { el.remove(); return; }
      headerDone = true; el.replace(siteHeader(pathname, region) + (opts.offerUs ? usOfferBar() : "") + (opts.search || ""), { html: true });
    } })
    .on("nav.ls-tabbar", { element(el) {
      if (tabDone) { el.remove(); return; }
      tabDone = true; el.replace(siteTabbar(pathname), { html: true });
    } })
    .on("footer", { element(el) {
      if (footerDone) return;
      footerDone = true;
      if (signup) el.before(signup, { html: true });
      el.onEndTag((end) => { end.before(`<p style="margin-top:8px;font-size:13px;color:#6B6780">${SUPPORT_LINK}</p>`, { html: true }); });
    } })
    .on("body", { element(el) {
      el.onEndTag((end) => {
        if (!footerDone) end.before(`${signup}<footer style="text-align:center;padding:24px 16px 96px;font-size:13px;color:#6B6780">${SUPPORT_LINK}</footer>`, { html: true });
        if (!tabDone) end.before(siteTabbar(pathname), { html: true });
        end.before(CHROME_SCRIPT + REGION_SCRIPT, { html: true });
      });
    } })
    .transform(response);
}
