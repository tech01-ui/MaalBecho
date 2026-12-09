// The frame around every screen of the tool (mobile first):
//   mode "site": public pages (hub, Digital Catalog page, sign up, log in): top header, footer
//   mode "app":  logged-in pages: left menu on computers (a slide-in menu on phones), top bar with the user's icon
//   mode "bare": the page editor (it has its own toolbar)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { esc } from '../build/templates.mjs';
import { SITE_URL, ROOT } from './config.mjs';
import { initials, avatarColor } from './avatar.mjs';
import { WA_PATH } from './icons.mjs';

export const csrfField = t => `<input type="hidden" name="_csrf" value="${esc(t)}">`;

// Files get a version in the address, so a changed style or script is never served from an old cache.
const verCache = new Map();
const ver = file => {
  const hit = verCache.get(file);
  if (hit && Date.now() - hit.at < 5000) return hit.v;
  let v = '1';
  try { v = crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'catalog/public', file))).digest('hex').slice(0, 8); } catch { /* keep 1 */ }
  verCache.set(file, { at: Date.now(), v });
  return v;
};
const asset = href => (href.startsWith('/tools/assets/') ? `${href}?v=${ver(href.replace('/tools/assets/', ''))}` : href);

const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>', edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 01-2 2H4a2 2 0 01-2-2v-6z"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  user: '<path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/>', shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>', menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  phone: '<path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 7l-10 6L2 7"/>', eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/>', trash: '<path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/>', help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01"/>',
  left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>', x: '<path d="M18 6L6 18M6 6l12 12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
};
export const icon = (n, size = 20) => n === 'wa' ? `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><path d="${WA_PATH}"/></svg>` : `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

export const logo = (cls = '') => `<a class="brand${cls ? ' ' + cls : ''}" href="/" aria-label="Maalbecho home"><img class="brand-mark" src="/assets/brand/maalbecho-box.png" alt="" width="200" height="149"><div class="brand-text"><div class="logo">maalbecho<span>.</span></div><small>Factory se market tak</small></div></a>`;

/** The round icon with the person's initials and its drop-down. Closes when you click elsewhere (app.js). */
export function avatarMenu(user, csrf) {
  const dot = (cls = '') => `<span class="avatar${cls}" style="background:${avatarColor(user.name)}" aria-hidden="true">${esc(initials(user.name))}</span>`;
  return `<details class="av"><summary aria-label="Account menu">${dot()}<span class="av-name">${esc(String(user.name).split(' ')[0])}</span><span class="av-caret" aria-hidden="true"></span></summary>
<div class="av-panel"><div class="av-head">${dot(' lg')}<div><b>${esc(user.name)}</b><small>${esc(user.email)}</small></div></div>
<a href="/tools/app">${icon('home', 18)} My page</a><a href="/tools/profile">${icon('user', 18)} Profile</a>${user.role === 'admin' ? `<a href="/tools/admin">${icon('shield', 18)} Admin</a>` : ''}
<form method="post" action="/tools/logout">${csrfField(csrf)}<button type="submit">Log out</button></form></div></details>`;
}

const head = ({ title, desc, robots, path: p, css }) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#12283d">
<meta name="robots" content="${robots}"><title>${esc(title)} | Maalbecho Digital Catalog</title><meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(SITE_URL + p)}"><link rel="icon" type="image/svg+xml" href="/lp/favicon.svg"><link rel="apple-touch-icon" href="/lp/favicon-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,900&display=swap">
<link rel="stylesheet" href="${asset('/tools/assets/tools.css')}">${css ? `<link rel="stylesheet" href="${asset(css)}">` : ''}</head>`;

const scripts = script => `<script src="${asset('/tools/assets/app.js')}" defer></script>${script && script !== '/tools/assets/app.js' ? `<script src="${asset(script)}" defer></script>` : ''}`;

// ---------------------------------------------------------------- logged-in frame
const side = (active, user) => {
  const item = (key, href, label, ic, badge = 0, newTab = false) => `<a href="${href}" class="side-link${active === key ? ' on' : ''}"${active === key ? ' aria-current="page"' : ''}${newTab ? ' target="_blank" rel="noopener" title="Opens in a new tab"' : ''}>${icon(ic)}<span>${label}</span>${newTab ? '<i class="ext" aria-hidden="true">↗</i><span class="sr"> (opens in a new tab)</span>' : ''}${badge ? `<em class="badge-n">${badge > 99 ? '99+' : badge}</em>` : ''}</a>`;
  return `<aside class="side" aria-label="Menu"><div class="side-top">${logo()}<small>Digital Catalog</small></div>
<nav class="side-nav" aria-label="Main">${item('app', '/tools/app', 'Overview', 'home')}${item('editor', '/tools/editor', 'Edit page', 'edit')}${item('leads', '/tools/leads', 'Enquiries', 'inbox', user.newLeads)}${item('share', '/tools/share', 'Share', 'share')}${item('profile', '/tools/profile', 'Profile', 'user')}${item('help', '/tools/help', 'Help guide', 'book')}
${user.role === 'admin' ? `<p class="side-group">Maalbecho team</p>${item('admin', '/tools/admin', 'Companies', 'shield')}${item('adminleads', '/tools/admin/leads', 'All enquiries', 'inbox')}${item('reports', '/tools/admin/reports', 'Reports', 'flag', user.openReports)}` : ''}</nav>
<div class="side-foot"><a href="/tools/">All free tools</a><a href="/tools/terms">Rules</a><a href="/privacy.html">Privacy</a></div></aside>`;
};

function appFrame({ body, user, csrf, active }) {
  return `<body class="app-body"><input type="checkbox" id="navt" class="navt" aria-hidden="true" tabindex="-1">
<div class="shell">${side(active, user)}<label for="navt" class="scrim"></label>
<div class="main"><header class="topbar"><label for="navt" class="menubtn" role="button" tabindex="0" aria-label="Open menu">${icon('menu', 22)}</label>${logo('only-sm')}<span class="grow"></span>
<a class="btn sm secondary hide-sm" href="/tools/editor">Edit my page</a>${avatarMenu(user, csrf)}</header>
<main class="content" id="main">${body}</main></div></div>`;
}

// ---------------------------------------------------------------- public frame
const NAV = [['/tools/', 'Free tools'], ['/tools/digital-catalog/', 'Digital Catalog'], ['/blog/', 'Blog']];
function siteFrame({ body, user, csrf }) {
  const links = NAV.map(([h, l]) => `<a href="${h}">${l}</a>`).join('');
  const auth = user ? `<a class="btn sm" href="/tools/app">My page</a>${avatarMenu(user, csrf)}` : `<a class="login-link" href="/tools/login">Log in</a><a class="btn sm" href="/tools/signup">Start free</a>`;
  return `<body class="site-body"><a class="skip" href="#main">Skip to content</a>
<header class="sitehead"><div class="wrap sitehead-row">${logo()}<nav class="sitenav" aria-label="Main">${links}</nav><span class="grow"></span><div class="siteauth">${auth}</div>
<details class="sitemenu"><summary aria-label="Menu">${icon('menu', 22)}</summary><div class="sitepanel">${links}${user ? '<a href="/tools/profile">Profile</a>' : '<a href="/tools/login">Log in</a>'}</div></details></div></header>
<main class="page" id="main">${body}</main>
<footer class="sitefoot"><div class="wrap"><div class="footgrid"><div>${logo('light')}<p>Free tools for manufacturers, distributors and wholesalers.</p></div>
<div><h4>Tools</h4><a href="/tools/">All free tools</a><a href="/tools/digital-catalog/">Digital Catalog</a><a href="/tools/signup">Make my page</a></div>
<div><h4>Maalbecho</h4><a href="/">Home</a><a href="/blog/">Blog</a><a href="/case-studies/">Case studies</a></div>
<div><h4>Legal</h4><a href="/tools/terms">Rules for company pages</a><a href="/privacy.html">Privacy Policy</a></div></div>
<p class="footbar">&copy; ${new Date().getFullYear()} Maalbecho, a <a href="https://www.teamvariance.com/">Team Variance</a> company</p></div></footer>`;
}

/** mode: 'site' | 'app' | 'bare'. active: which left-menu item is highlighted (app mode). */
export function layout({ title, body, user, csrf, desc = 'Make a free catalog page for your company in 5 minutes. Share it, get enquiries.', robots = 'noindex,nofollow', path: p = '/tools/', css = '', script = '', mode = 'site', active = '', bare = false }) {
  const m = bare ? 'bare' : mode;
  const frame = m === 'app' && user ? appFrame({ body, user, csrf, active }) : m === 'bare' ? `<body class="bare">${body}` : siteFrame({ body, user, csrf });
  return `${head({ title, desc, robots, path: p, css })}${frame}${scripts(script)}</body></html>`;
}
