// Screens for companies (sign up, setup, editor, leads, stats, share, settings) and the Maalbecho staff admin.
// Server-rendered, no inline scripts: app.js / editor.js read data-attributes.
import * as T from '../build/templates.mjs';
import { BASE, SUPPORT_EMAIL } from './config.mjs';
import { e, pageUrl, assetVersion } from './render.mjs';
import { CATEGORIES, categoryLabel } from './lib/samples.mjs';
import { GROUPS, SECTION_TYPES, THEMES, ACCENTS, LANGS } from './lib/sections.mjs';
import { LEAD_STATUSES } from './db.mjs';

const A = f => `${BASE}/assets/${f}?v=${assetVersion()}`;
const csrfField = t => `<input type="hidden" name="_csrf" value="${e(t)}">`;
const jsonScript = (id, v) => `<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')}</script>`;
const fmt = d => (d ? new Date(d.replace(' ', 'T') + (d.length > 10 ? 'Z' : '')).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '');
const fmtDay = d => (d ? new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
export const flash = f => (f ? `<div class="flash ${f.type || 'ok'}" role="status">${e(f.text)}</div>` : '');
export const errList = list => (list && list.length ? `<div class="flash err" role="alert"><strong>Please fix:</strong><ul>${list.map(x => `<li>${e(x)}</li>`).join('')}</ul></div>` : '');
const STATUS_LABEL = { draft: 'Not live', live: 'Live', stopped: 'Stopped by Maalbecho' };
const badge = s => `<span class="badge ${e(s)}">${e(STATUS_LABEL[s] || s)}</span>`;

function shell({ title, body, user, csrf, active = '', admin = false, scripts = '', bodyClass = '', bare = false }) {
  const links = admin
    ? [['companies', `${BASE}/admin/`, 'Companies'], ['reports', `${BASE}/admin/reports`, 'Reports'], ['audit', `${BASE}/admin/audit`, 'Log']]
    : [['home', `${BASE}/app/`, 'Dashboard'], ['edit', `${BASE}/app/edit`, 'Edit page'], ['leads', `${BASE}/app/leads`, 'Leads'], ['stats', `${BASE}/app/stats`, 'Visits'], ['share', `${BASE}/app/share`, 'Share'], ['settings', `${BASE}/app/settings`, 'Settings']];
  const nav = user ? `<nav class="an" aria-label="Main">${links.map(l => `<a href="${l[1]}"${active === l[0] ? ' aria-current="page"' : ''}>${l[2]}</a>`).join('')}
${user.role === 'staff' && !admin ? `<a href="${BASE}/admin/">Admin</a>` : ''}${admin ? `<a href="${BASE}/app/">My page</a>` : ''}
<form method="post" action="${BASE}/logout" class="inline">${csrfField(csrf)}<button type="submit" class="linklike">Log out</button></form></nav>` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${e(title)} | Maalbecho Digital Catalog</title><link rel="icon" type="image/svg+xml" href="/lp/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800&display=swap">
<link rel="stylesheet" href="${A('app.css')}"></head><body class="${bodyClass}">
${bare ? `${body}<script src="${A('app.js')}" defer></script>${scripts}</body></html>` : `<header class="ah"><a class="logo" href="${user ? `${BASE}/app/` : `${BASE}/`}">maalbecho<span>.</span> <small>${admin ? 'catalog admin' : 'Digital Catalog'}</small></a>${nav}</header>
<main class="am">${body}</main><script src="${A('app.js')}" defer></script>${scripts}</body></html>`}`;
}

// ---------------------------------------------------------------- marketing pages (site look)
export function toolsIndex() {
  const h = T.head({ title: 'Free tools for manufacturers, distributors and wholesalers', description: 'Free Maalbecho tools that help Indian manufacturers, distributors and wholesalers get more buyers. Start with a Digital Catalog page in 5 minutes.', path: '/tools/' });
  const body = `<section class="page-head"><div class="wrap"><div class="eyebrow">Tools</div><h1>Free tools to grow your sales.</h1><p class="lead">Simple tools for manufacturers, distributors and wholesalers. No design or code skills needed.</p></div></section>
<section><div class="wrap"><div class="posts"><article class="post-card"><div class="ph empty"><span>catalog<b>.</b></span></div><div class="body"><ul class="tags"><li><span>Free</span></li><li><span>New</span></li></ul>
<h2><a href="${BASE}/">Digital Catalog</a></h2><p>Make your catalog page in 5 minutes. Show your products, get enquiries on WhatsApp, phone and email, and share one link everywhere.</p><a class="btn" href="${BASE}/signup">Make my page →</a></div></article></div></div></section>`;
  return T.page({ active: 'tools', h, body });
}

export function catalogLanding() {
  const h = T.head({ title: 'Digital Catalog: make your catalog page in 5 minutes', description: 'Free catalog page for manufacturers, distributors and wholesalers. Products, enquiry form, WhatsApp and call buttons, QR code and brochure. Live in 5 minutes.', path: `${BASE}/` });
  const steps = [['Sign up', 'Mobile number, email and a password. Nothing to confirm.'], ['Quick setup', 'Logo, a few products and your contact details.'], ['Edit', 'Your page is already filled in. Change what you like.'], ['Deploy', 'Press one button. Your page is live.'], ['Share', 'Link, QR code and social buttons. Get leads.']];
  const body = `<section class="page-head"><div class="wrap"><div class="eyebrow">Free tool · Digital Catalog</div><h1>Make your catalog page in 5 minutes.</h1>
<p class="lead">A clean page for your company at <b>maalbecho.com/manufacturers/your-company/</b>, with your products, an enquiry form and WhatsApp and call buttons. Free.</p>
<p><a class="btn" href="${BASE}/signup">Make my free page →</a> &nbsp; <a class="text-link" href="${BASE}/login">I already have an account</a></p></div></section>
<section><div class="wrap"><h2>How it works</h2><ol class="steps-list">${steps.map(s => `<li><b>${s[0]}:</b> ${s[1]}</li>`).join('')}</ol></div></section>
<section class="cream"><div class="wrap"><h2>Made to bring you buyers</h2><ul class="feature-list">
<li><b>Enquire button on every product</b> so you know what the buyer wants.</li><li><b>WhatsApp and Call buttons</b> that stay on screen on mobile.</li>
<li><b>Email alert for every lead</b>, plus a leads list you can download.</li><li><b>QR code, share buttons and a brochure</b> for WhatsApp, LinkedIn, visiting cards and boxes.</li>
<li><b>Any language</b>: write your page in Hindi, Gujarati, Tamil, English or any other language.</li><li><b>Simple visit counts</b> that show which shared link brings buyers.</li></ul>
<p><a class="btn" href="${BASE}/signup">Make my free page →</a></p></div></section>`;
  return T.page({ active: 'tools', h, body });
}

// ---------------------------------------------------------------- signed-out screens
const authCard = (title, inner, user) => shell({ title, user, body: `<div class="card auth"><h1>${e(title)}</h1>${inner}</div>` });
const hp = '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">';

const pwField = (label, name, { auto = 'new-password', hint = '', min = '' } = {}) => `<label>${label}<span class="pw"><input name="${name}" type="password" ${min ? `minlength="${min}" ` : ''}maxlength="200" autocomplete="${auto}" required><button type="button" class="pw-toggle" data-pw aria-label="Show password" aria-pressed="false">Show</button></span>${hint ? `<small class="hint" data-hint="password">${hint}</small>` : ''}</label>`;
export function signup({ v = {}, errors = [], token }) {
  return authCard('Make your free catalog page', `${errList(errors)}${errors.some(x => /already registered/.test(x)) ? `<p class="flash warn">Already have an account? <a href="${BASE}/login"><b>Log in here</b></a> or <a href="${BASE}/forgot">reset your password</a>.</p>` : ''}<p class="muted">Just 3 things to start. Free, and no code or email to wait for.</p>
<form method="post" action="${BASE}/signup" novalidate data-signup><input type="hidden" name="_ft" value="${e(token)}">${hp}
<label>Mobile number<span class="phone-in"><i>+91</i><input name="phone" type="tel" inputmode="numeric" data-phone value="${e(v.phone)}" maxlength="20" autocomplete="tel-national" enterkeyhint="next" required autofocus placeholder="98765 43210"></span><small class="hint" data-hint="phone">10-digit mobile number</small></label>
<label>Email<input name="email" type="email" inputmode="email" autocapitalize="none" spellcheck="false" value="${e(v.email)}" maxlength="120" autocomplete="email" enterkeyhint="next" required placeholder="you@company.com"><small class="hint" data-hint="email">Buyer enquiries can be sent here</small></label>
${pwField('Choose a password', 'password', { hint: 'At least 10 characters', min: 10 })}
<button class="btn wide" type="submit">Create my account</button>
<p class="muted small center">By creating an account you agree that your page is public and that Maalbecho may switch off pages that break the rules. <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a></p></form><p class="muted center">Already have an account? <a href="${BASE}/login">Log in</a></p>`);
}
export const login = ({ error, token, email = '', next = '' }) => authCard('Log in', `${error ? `<div class="flash err" role="alert">${e(error)}</div>` : ''}
<form method="post" action="${BASE}/login"><input type="hidden" name="_ft" value="${e(token)}"><input type="hidden" name="next" value="${e(next)}">
<label>Mobile number or email<input name="login" value="${e(email)}" autocomplete="username" autocapitalize="none" spellcheck="false" enterkeyhint="next" required autofocus></label>
${pwField('Password', 'password', { auto: 'current-password' })}
<button class="btn wide" type="submit">Log in</button></form><p class="muted center"><a href="${BASE}/forgot">Forgot your password?</a> · <a href="${BASE}/signup">Make a free page</a></p>`);
export const forgot = ({ sent, error, token }) => authCard('Forgot your password?', sent
  ? '<p>If an account exists for that email, we have sent a link to choose a new password. Check your inbox (and spam folder).</p>'
  : `${error ? `<div class="flash err">${e(error)}</div>` : ''}<p class="muted">We will email you a link to choose a new password.</p><form method="post" action="${BASE}/forgot"><input type="hidden" name="_ft" value="${e(token)}">${hp}
<label>Email<input name="email" type="email" autocomplete="email" required></label><button class="btn wide" type="submit">Send the link</button></form>`);
export const reset = ({ t, error, token }) => authCard('Choose a new password', `${error ? `<div class="flash err">${e(error)}</div>` : ''}
<form method="post" action="${BASE}/reset"><input type="hidden" name="_ft" value="${e(token)}"><input type="hidden" name="t" value="${e(t)}">
<label>New password (10 or more characters)<input name="password" type="password" minlength="10" autocomplete="new-password" required></label><button class="btn wide" type="submit">Save new password</button></form>`);
export const message = (title, text, link = [`${BASE}/app/`, 'Continue'], user) => authCard(title, `<p>${e(text)}</p><p><a class="btn" href="${e(link[0])}">${e(link[1])}</a></p>`, user);

// ---------------------------------------------------------------- setup wizard
export const SETUP_STEPS = ['company', 'logo', 'line', 'products', 'contact', 'look'];
const STEP_TITLE = { company: 'Your company', logo: 'Your logo', line: 'What do you make?', products: 'Your main products', contact: 'How can buyers reach you?', look: 'Pick a look' };
export function setup({ step, company, page, user, csrf, errors = [] }) {
  const n = SETUP_STEPS.indexOf(step), pct = Math.round((n / SETUP_STEPS.length) * 100);
  const hero = page.sections.find(s => s.type === 'hero').data, prods = page.sections.find(s => s.type === 'products').data.items, c = page.contact;
  const multipart = step === 'logo' || step === 'products';
  let inner = '';
  if (step === 'company') inner = `<label>Company name<input name="name" value="${e(company.name === 'My company' && !company.setup_done ? '' : company.name)}" maxlength="80" autocomplete="organization" enterkeyhint="next" required autofocus placeholder="e.g. Sharma Steel Works"></label>
<label>City<input name="city" value="${e(company.city)}" maxlength="60" autocomplete="address-level2" enterkeyhint="next" placeholder="e.g. Rajkot"></label>
<label>What do you sell? <small class="muted">We fill your page with matching sample text</small><select name="category">${CATEGORIES.map(c2 => `<option value="${c2[0]}"${company.category === c2[0] ? ' selected' : ''}>${e(c2[1])}</option>`).join('')}</select></label>
<label>Your name <small class="muted">(optional)</small><input name="owner" value="${e(user.name && !user.name.includes('@') && user.name === user.email.split('@')[0] ? '' : user.name)}" maxlength="80" autocomplete="name" enterkeyhint="done" placeholder="e.g. Ramesh Sharma"></label>`;
  if (step === 'logo') inner = `${page.brand.logo ? `<p><img class="thumb big" src="${e(page.brand.logo)}" alt="Your logo"></p>` : ''}<label>Upload your logo<input type="file" name="logo" accept="image/jpeg,image/png,image/webp,image/gif"></label><p class="muted">A square logo looks best. JPG, PNG or WebP, up to 10 MB. No logo yet? Skip this step.</p>`;
  if (step === 'line') inner = `<label>Headline<input name="headline" value="${e(hero.headline)}" maxlength="90" placeholder="${e(company.name)}"></label>
<label>One line about what you make<textarea name="text" rows="3" maxlength="240" placeholder="e.g. Quality steel pipes and sheets, made to size and delivered across India.">${e(hero.text)}</textarea></label><p class="muted">Write in any language. Buyers see it exactly as you type it.</p>`;
  if (step === 'products') inner = `<p class="muted">Add 3 to 6 products now. You can add more later (up to 60).</p>
<div class="pickall"><button type="button" class="btn ghost" id="pickAll">Pick photos for all products at once</button><input type="file" id="pickAllInput" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden><p class="muted small" id="pickAllNote">Choose up to 6 photos. They go to Product 1, 2, 3 in the order you pick, and the file name becomes the product name if that is still empty. You can change any of them below.</p></div>${Array.from({ length: 6 }, (_, i) => {
    const p = prods[i] || {};
    return `<fieldset class="prod"><legend>Product ${i + 1}${i < 3 ? '' : ' (optional)'}</legend><input type="hidden" name="pid${i}" value="${e(p.id || '')}">
<label>Name<input name="pname${i}" value="${e(p.name || '')}" maxlength="80"></label><label>Short details<input name="pdetails${i}" value="${e(p.details || '')}" maxlength="300"></label>
<div class="photo-row">${p.image ? `<img class="thumb" src="${e(p.image)}" alt="">` : ''}<label>${p.image ? 'Change photo' : 'Photo'}<input type="file" name="pimage${i}" accept="image/jpeg,image/png,image/webp,image/gif"></label></div></fieldset>`;
  }).join('')}`;
  if (step === 'contact') inner = `<label>Phone number<span class="phone-in"><i>+91</i><input name="phone" type="tel" inputmode="numeric" data-phone value="${e(c.phone)}" maxlength="20" autocomplete="tel-national" enterkeyhint="next" autofocus></span></label>
<label>WhatsApp number <small class="muted">(leave empty if same as phone)</small><span class="phone-in"><i>+91</i><input name="whatsapp" type="tel" inputmode="numeric" data-phone value="${e(c.whatsapp)}" maxlength="20" enterkeyhint="next"></span></label>
<label>Email for buyers<input name="email" type="email" inputmode="email" autocapitalize="none" value="${e(c.email)}" maxlength="120" enterkeyhint="next"></label>
<label>Address<textarea name="address" rows="2" maxlength="300" autocomplete="street-address">${e(c.address)}</textarea></label>`;
  if (step === 'look') inner = `<div class="looks" id="looks" style="--demo-accent:${page.look.accent === 'custom' && page.look.custom ? page.look.custom : (ACCENTS.find(a => a[0] === page.look.accent) || ACCENTS[0])[2]}">${THEMES.map(t => `<label class="look-opt"><input type="radio" name="theme" value="${t[0]}"${page.look.theme === t[0] ? ' checked' : ''}><span class="look-demo look-${t[0]}"><i></i><i></i><i></i><em class="demo-btn"></em></span>${e(t[1])}</label>`).join('')}</div>
<p class="lbl">Colour</p><div class="swatches">${ACCENTS.map(a => `<label class="sw" title="${e(a[1])}"><input type="radio" name="accent" value="${a[0]}" data-hex="${a[2]}"${page.look.accent === a[0] ? ' checked' : ''}><span style="background:${a[2]}"></span>${e(a[1])}</label>`).join('')}<label class="sw" title="Pick any colour"><input type="radio" name="accent" value="custom" data-custom${page.look.accent === 'custom' ? ' checked' : ''}><span class="sw-rainbow"${page.look.custom ? ` style="background:${e(page.look.custom)}"` : ''}></span>Your own</label></div>
<p class="muted small cp-hint">Any colour: click or drag in the box below, then slide the strip to change the shade.</p><div id="cpHost" data-start="${e(page.look.custom || (ACCENTS.find(a => a[0] === page.look.accent) || ACCENTS[0])[2])}"></div><input type="hidden" name="custom" id="customColor" value="${e(page.look.custom || '')}">
<label>Main language of your page<select name="lang">${LANGS.map(l => `<option value="${l[0]}"${page.look.lang === l[0] ? ' selected' : ''}>${e(l[1])}</option>`).join('')}</select></label>`;
  const body = `<div class="card setup"><div class="progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${Math.max(6, pct)}%"></span></div>
<p class="muted">Step ${n + 1} of ${SETUP_STEPS.length}</p><h1>${e(STEP_TITLE[step])}</h1>${errList(errors)}
<form method="post" action="${BASE}/app/setup/${step}"${multipart ? ' enctype="multipart/form-data"' : ''} data-busy>${csrfField(csrf)}${inner}
<div class="btns">${n > 0 ? `<a class="btn ghost" href="${BASE}/app/setup/${SETUP_STEPS[n - 1]}">← Back</a>` : '<span></span>'}<span>${step === 'company' ? '' : `<a class="linklike" href="${BASE}/app/setup/${step}/skip">Skip</a> `}<button class="btn" type="submit">${n === SETUP_STEPS.length - 1 ? 'See my page →' : 'Next →'}</button></span></div></form></div>`;
  return shell({ title: STEP_TITLE[step], body, user, csrf, bodyClass: 'narrow', scripts: step === 'products' ? `<script src="${A('imgtools.js')}" defer></script>` : step === 'look' ? `<script src="${A('colorpicker.js')}" defer></script>` : '' });
}

// ---------------------------------------------------------------- dashboard
export function dashboard({ company, pageRow, check, totals, recent, user, csrf, msg }) {
  const live = company.status === 'live', url = pageUrl(company.slug);
  const stopped = company.status === 'stopped' ? `<div class="flash err">Maalbecho switched off your page. Reason: ${e(company.stop_reason || 'not given')}. Questions? Write to ${e(SUPPORT_EMAIL)}.</div>` : '';
  const unsaved = pageRow.live_json && pageRow.live_json !== pageRow.draft_json;
  const body = `${flash(msg)}${stopped}<div class="bar"><h1>${e(company.name)}</h1>${badge(company.status)}</div>
<div class="cards3">
<div class="card"><h2>Your page</h2>${live ? `<p><a href="${url}" target="_blank" rel="noopener" class="big-link">maalbecho.com${url}</a></p>` : `<p class="muted">Not live yet. Address: maalbecho.com${url}</p>`}
${unsaved ? '<p class="note">You have changes that are not live yet.</p>' : ''}<p class="btns"><a class="btn" href="${BASE}/app/edit">Edit page</a>${live ? `<a class="btn ghost" href="${BASE}/app/share">Share</a>` : ''}</p></div>
<div class="card"><h2>Ready to go live</h2><div class="meter"><span style="width:${check.percent}%"></span></div><p class="muted">${check.percent}% done</p>
<ul class="checklist">${check.items.map(i => `<li class="${i.ok ? 'ok' : ''}">${e(i.label)}</li>`).join('')}</ul></div>
<div class="card"><h2>Last 7 days</h2><ul class="kpis"><li><b>${totals.views}</b><span>Visits</span></li><li><b>${totals.wa + totals.calls}</b><span>Calls + WhatsApp</span></li><li><b>${totals.leads}</b><span>Leads</span></li></ul><a href="${BASE}/app/stats">See all visits →</a></div></div>
<div class="card"><div class="bar"><h2>Latest leads</h2><a href="${BASE}/app/leads">All leads →</a></div>${recent.length ? leadsTable(recent, csrf, true) : '<p class="muted">No leads yet. Share your page to get your first enquiry.</p>'}</div>`;
  return shell({ title: 'Dashboard', body, user, csrf, active: 'home' });
}

// ---------------------------------------------------------------- editor
export function editor({ company, pageRow, page, check, user, csrf, msg, errors }) {
  const unlive = pageRow.live_json && pageRow.live_json !== pageRow.draft_json ? 1 : 0;
  const stopped = company.status === 'stopped';
  const done = check.items.filter(i => i.ok).length;
  const body = `<div class="fe" id="editor" data-csrf="${e(csrf)}" data-rev="${pageRow.draft_rev}" data-company="${company.id}" data-stopped="${stopped ? 1 : 0}" data-status="${e(company.status)}" data-unlive="${unlive}" data-view="edit">
<header class="fe-top">
<a class="fe-back" href="${BASE}/app/" title="Back to dashboard">← <span>Dashboard</span></a>
<div class="fe-title"><b>${e(company.name)}</b><span class="save-state" id="saveState" role="status" aria-live="polite">All changes saved</span></div>
<span class="fe-chip" id="liveChip" role="status"></span>
<span class="hb-seg fe-dev" id="devSeg" role="group" aria-label="Preview size"><button type="button" data-w="mobile">Phone</button><button type="button" data-w="tablet">Tablet</button><button type="button" data-w="desktop">Computer</button></span>
<span class="hb-seg fe-view" id="viewSeg" role="group" aria-label="Show"><button type="button" data-v="edit" aria-pressed="true">Edit</button><button type="button" data-v="preview" aria-pressed="false">Preview</button></span>
<div class="fe-actions">
<button type="button" class="btn ghost sm" id="undoBtn" disabled title="Undo (Ctrl+Z)">↶<span> Undo</span></button><button type="button" class="btn ghost sm" id="redoBtn" disabled title="Redo (Ctrl+Y)">↷<span> Redo</span></button>
<details class="fe-menu" id="edCheck"><summary class="btn ghost sm"><span class="ck-count">${done} of ${check.items.length}</span> ready</summary>
<div class="fe-pop"><div class="meter"><span style="width:${check.percent}%"></span></div><p class="muted small">Finish these to turn on Deploy:</p><ul class="ck-list">${check.items.map(i => `<li class="${i.ok ? 'ok' : ''}" data-key="${i.key}">${e(i.label)}</li>`).join('')}</ul></div></details>
<details class="fe-menu fe-more"><summary class="btn ghost sm" aria-label="More">⋯</summary><div class="fe-pop right">
<button type="submit" form="pvFormTab" class="menu-item">Open full preview in a new tab</button>
${company.status === 'live' ? `<a class="menu-item" href="${pageUrl(company.slug)}" target="_blank" rel="noopener">View live page</a>` : ''}
${pageRow.live_json ? `<form method="post" action="${BASE}/app/revert" data-confirm="Throw away all changes since your last Deploy and go back to the live version?">${csrfField(csrf)}<button class="menu-item" type="submit">Back to live version</button></form>` : ''}
${company.status === 'live' ? `<form method="post" action="${BASE}/app/unpublish" data-confirm="Take your page off the internet? You can deploy it again any time.">${csrfField(csrf)}<button class="menu-item danger" type="submit">Unpublish</button></form>` : ''}
</div></details>
<form method="post" action="${BASE}/app/deploy" class="inline" id="deployForm">${csrfField(csrf)}<input type="hidden" name="rev" id="deployRev" value="${pageRow.draft_rev}"><button class="btn" type="submit" id="deployBtn"${check.ready && !stopped ? '' : ' disabled'}>Deploy${company.status === 'live' ? ' changes' : ''}</button></form>
</div></header>
<div class="fe-body">
<aside class="fe-left"><div class="fe-notes">${flash(msg)}${errList(errors)}</div>
<div class="fe-tabs" role="tablist" aria-label="Editor sections"><button type="button" role="tab" data-tab="sections" aria-selected="true">Sections</button><button type="button" role="tab" data-tab="design" aria-selected="false">Design</button><button type="button" role="tab" data-tab="details" aria-selected="false">Details</button></div>
<div class="fe-panels" id="edLeft" aria-label="Page parts"></div></aside>
<section class="fe-right" aria-label="Preview"><button type="button" class="fe-fold" id="foldBtn" title="Hide or show the side panel" aria-label="Hide or show the side panel">«</button>
<div class="pv-stage" id="pvStage"><div class="pv-dev mobile" id="pvWrap"><iframe id="pvFrame" name="pvFrame" sandbox="allow-scripts" title="Preview of your page"></iframe></div></div>
<div class="img-menu" id="imgMenu" hidden role="menu"><button type="button" class="btn sm" id="imgReplace">Replace picture</button><button type="button" class="btn ghost sm danger" id="imgRemove">Remove</button><button type="button" class="mini" id="imgClose" aria-label="Close">✕</button></div>
<p class="pv-hint" id="pvHint">Click any text or picture to change it.</p></section>
</div>
<form id="pvFormTab" method="post" action="${BASE}/app/preview" target="_blank" hidden>${csrfField(csrf)}<input type="hidden" name="page" id="pvPageTab"></form>
<input type="file" id="pickOne" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
</div>
${jsonScript('edSchema', { groups: GROUPS, sections: SECTION_TYPES, themes: THEMES, accents: ACCENTS })}${jsonScript('edPage', page)}`;
  return shell({ title: 'Edit your page', body, user, csrf, active: 'edit', bare: true, bodyClass: 'fe-page', scripts: `<script src="${A('imgtools.js')}" defer></script><script src="${A('colorpicker.js')}" defer></script><script src="${A('editor.js')}" defer></script>` });
}

// ---------------------------------------------------------------- leads
const SRC_LABEL = { wa: 'WhatsApp', li: 'LinkedIn', fb: 'Facebook', x: 'X', em: 'Email', qr: 'QR code', direct: 'Direct / Google', ig: 'Instagram' };
export const srcLabel = s => SRC_LABEL[s] || s;
const KIND_LABEL = { form: 'Form', enquire: 'Product', brochure: 'Brochure' };
function leadsTable(rows, csrf, compact = false) {
  return `<div class="tw"><table><thead><tr><th>When</th><th>Buyer</th><th>Product / message</th>${compact ? '' : '<th>From</th>'}<th>Status</th></tr></thead><tbody>
${rows.map(l => `<tr><td>${e(fmt(l.created_at))}</td><td><b>${e(l.name)}</b><br><a href="tel:${e(l.phone)}">${e(l.phone)}</a>${l.email ? `<br><a href="mailto:${e(l.email)}">${e(l.email)}</a>` : ''}</td>
<td>${l.product_name ? `<b>${e(l.product_name)}</b><br>` : ''}${e(l.message).slice(0, 300)}</td>${compact ? '' : `<td>${e(KIND_LABEL[l.kind])}<br><small>${e(srcLabel(l.src))}</small></td>`}
<td><form method="post" action="${BASE}/app/leads/${l.id}/status" class="inline status-form">${csrfField(csrf)}<select name="status" aria-label="Status" data-autosubmit>${LEAD_STATUSES.map(s => `<option value="${s}"${l.status === s ? ' selected' : ''}>${s[0].toUpperCase() + s.slice(1)}</option>`).join('')}</select><noscript><button class="linklike">Save</button></noscript></form></td></tr>`).join('')}
</tbody></table></div>`;
}
export function leadsPage({ rows, counts, status, user, csrf, msg }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const tabs = [['', `All (${total})`], ...LEAD_STATUSES.map(s => [s, `${s[0].toUpperCase() + s.slice(1)} (${counts[s] || 0})`])];
  const body = `${flash(msg)}<div class="bar"><h1>Leads</h1><a class="btn ghost" href="${BASE}/app/leads.csv">Download CSV</a></div>
<nav class="tabs">${tabs.map(t => `<a href="${BASE}/app/leads${t[0] ? `?status=${t[0]}` : ''}"${status === t[0] ? ' aria-current="page"' : ''}>${e(t[1])}</a>`).join('')}</nav>
${rows.length ? leadsTable(rows, csrf) : '<div class="card empty"><p>No leads here yet.</p><a class="btn" href="' + BASE + '/app/share">Share your page</a></div>'}`;
  return shell({ title: 'Leads', body, user, csrf, active: 'leads' });
}

// ---------------------------------------------------------------- stats
export function statsPage({ t7, t30, bySrc, byDay, user, csrf }) {
  const kpi = (t, label) => `<div class="card"><h2>${label}</h2><ul class="kpis"><li><b>${t.views}</b><span>Visits</span></li><li><b>${t.wa}</b><span>WhatsApp taps</span></li><li><b>${t.calls}</b><span>Call taps</span></li><li><b>${t.enquire}</b><span>Enquire taps</span></li><li><b>${t.leads}</b><span>Leads</span></li></ul></div>`;
  const body = `<div class="bar"><h1>Visits and clicks</h1></div><div class="cards2">${kpi(t7, 'Last 7 days')}${kpi(t30, 'Last 30 days')}</div>
<div class="card"><h2>Where buyers came from (30 days)</h2><p class="muted">Share your page with the buttons on the Share screen: then we can tell which one brings buyers.</p>
${bySrc.length ? `<div class="tw"><table><thead><tr><th>Source</th><th>Visits</th><th>WhatsApp</th><th>Calls</th><th>Enquire</th><th>Leads</th></tr></thead><tbody>${bySrc.map(r => `<tr><td>${e(srcLabel(r.src))}</td><td>${r.views}</td><td>${r.wa}</td><td>${r.calls}</td><td>${r.enquire}</td><td>${r.leads}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No visits yet.</p>'}</div>
<div class="card"><h2>Day by day (30 days)</h2>${byDay.length ? `<div class="tw"><table><thead><tr><th>Day</th><th>Visits</th><th>Clicks</th><th>Leads</th></tr></thead><tbody>${byDay.map(r => `<tr><td>${e(fmtDay(r.day))}</td><td>${r.views}</td><td>${r.clicks}</td><td>${r.leads}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No visits yet.</p>'}</div>`;
  return shell({ title: 'Visits', body, user, csrf, active: 'stats' });
}

// ---------------------------------------------------------------- share
// The start of the address is fixed; only the last part is the company's. Checked live by app.js (data-slugform).
const addressForm = ({ company, csrf, value, back = '' }) => `<form method="post" action="${BASE}/app/settings/slug" class="addr" data-slugform data-current="${e(company.slug)}" data-check="${BASE}/app/slug-check">${csrfField(csrf)}${back ? `<input type="hidden" name="back" value="${e(back)}">` : ''}
<label for="slugInput">Page address</label><div class="addr-row"><span class="addr-fixed">maalbecho.com/manufacturers/</span><input id="slugInput" name="slug" value="${e(value ?? company.slug)}" maxlength="60" pattern="[a-z0-9\-]{3,60}" autocapitalize="none" spellcheck="false" autocomplete="off" required><span class="addr-fixed">/</span><button class="btn sm" type="submit" disabled>Save</button></div>
<small class="hint" data-slughint>Starts as your company name. You can change this last part: small English letters, numbers and dashes.${company.status === 'live' ? ' Your old link keeps working.' : ''}</small></form>`;
export function sharePage({ company, url, qrSvg, user, csrf, justDeployed, msg, errors = [], slugValue }) {
  const live = company.status === 'live';
  const enc = encodeURIComponent, u = s => `${url}?s=${s}`;
  const text = `${company.name}: see our products and send an enquiry`;
  const links = [['WhatsApp', `https://wa.me/?text=${enc(`${text} ${u('wa')}`)}`], ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u('li'))}`],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${enc(u('fb'))}`], ['X', `https://twitter.com/intent/tweet?url=${enc(u('x'))}&text=${enc(text)}`],
    ['Email', `mailto:?subject=${enc(company.name)}&body=${enc(`${text}\n${u('em')}`)}`]];
  const body = `${flash(msg)}${errList(errors)}${justDeployed ? '<div class="flash ok celebrate" role="status"><b>Your page is live!</b> Now share it so buyers can find you.</div>' : ''}
<div class="bar"><h1>Share your page</h1></div>${live ? '' : `<div class="flash warn">Your page is not live yet. <a href="${BASE}/app/edit">Deploy it</a> first, then share it.</div>`}
<div class="cards2"><div class="card"><h2>Your link</h2>${addressForm({ company, csrf, value: slugValue, back: 'share' })}<div class="copyrow"><input readonly value="${e(url)}" aria-label="Your page link" id="shareUrl"><button type="button" class="btn" data-copy="${e(url)}">Copy</button></div>
<p class="btns share-btns">${links.map(l => `<a class="btn ghost" href="${e(l[1])}" target="_blank" rel="noopener">${l[0]}</a>`).join('')}</p>
<p class="muted">Each button adds a small tag to the link, so the Visits screen can show which one brings buyers.</p></div>
<div class="card qr"><h2>QR code</h2><div class="qrbox">${qrSvg}</div><p class="btns"><a class="btn ghost" href="${BASE}/app/qr.png" download="${e(company.slug)}-qr.png">Download PNG</a><a class="btn ghost" href="${BASE}/app/qr.svg" download="${e(company.slug)}-qr.svg">Download SVG (for printing)</a></p>
<p class="muted">Print it on your visiting card, boxes, banners and shop counter.</p></div></div>
<div class="card"><h2>Share card</h2><p class="muted">This picture shows when your link is shared on WhatsApp, LinkedIn or Facebook.</p>${live ? `<img class="ogprev" src="${pageUrl(company.slug)}og.png" alt="Share card preview" width="600" height="315">` : '<p class="muted">Ready after your first Deploy.</p>'}</div>`;
  return shell({ title: 'Share', body, user, csrf, active: 'share' });
}

// ---------------------------------------------------------------- settings
export function settingsPage({ company, user, csrf, msg, errors = [], slugValue }) {
  const body = `${flash(msg)}${errList(errors)}<div class="bar"><h1>Settings</h1></div><div class="cards2">
<div class="card"><h2>Page address</h2>${addressForm({ company, csrf, value: slugValue })}</div>
<div class="card"><h2>Company</h2><form method="post" action="${BASE}/app/settings/company">${csrfField(csrf)}<label>Company name<input name="name" value="${e(company.name)}" maxlength="80" required></label>
<label>City<input name="city" value="${e(company.city)}" maxlength="60"></label><label>What do you sell?<select name="category">${CATEGORIES.map(c => `<option value="${c[0]}"${company.category === c[0] ? ' selected' : ''}>${e(c[1])}</option>`).join('')}</select></label>
<button class="btn" type="submit">Save</button></form></div>
<div class="card"><h2>Password</h2><form method="post" action="${BASE}/app/settings/password">${csrfField(csrf)}<label>Current password<input type="password" name="current" autocomplete="current-password" required></label>
<label>New password (10+ characters)<input type="password" name="next" minlength="10" autocomplete="new-password" required></label><button class="btn" type="submit">Change password</button></form></div>
<div class="card"><h2>Account</h2><p>${e(user.name)}<br>${e(user.email)}</p>
<p class="muted">To delete your account and page, write to ${e(SUPPORT_EMAIL)} from this email address.</p></div></div>`;
  return shell({ title: 'Settings', body, user, csrf, active: 'settings' });
}

// ---------------------------------------------------------------- admin
export function adminList({ rows, q, status, flagged, recent, user, csrf, msg, failedMail }) {
  const body = `${flash(msg)}${failedMail ? `<div class="flash err">${failedMail} email(s) could not be sent after many tries. Check the SMTP settings.</div>` : ''}<div class="bar"><h1>Companies</h1></div>
<form class="filters" method="get" action="${BASE}/admin/"><input name="q" value="${e(q)}" placeholder="Name, address or email" aria-label="Search">
<select name="status" aria-label="Status"><option value="">All</option>${['live', 'draft', 'stopped'].map(s => `<option value="${s}"${status === s ? ' selected' : ''}>${STATUS_LABEL[s]}</option>`).join('')}</select>
<label class="check"><input type="checkbox" name="flagged" value="1"${flagged ? ' checked' : ''}> Flagged</label><label class="check"><input type="checkbox" name="recent" value="1"${recent ? ' checked' : ''}> New this week</label><button class="btn ghost" type="submit">Filter</button></form>
<div class="tw"><table><thead><tr><th>Company</th><th>Owner</th><th>Status</th><th>Leads</th><th>Reports</th><th>Created</th></tr></thead><tbody>
${rows.map(r => `<tr${r.flagged ? ' class="flagged"' : ''}><td><a href="${BASE}/admin/companies/${r.id}"><b>${e(r.name)}</b></a><br><small>/manufacturers/${e(r.slug)}/</small>${r.flagged ? ' <span class="badge stopped">Flagged</span>' : ''}</td>
<td>${e(r.owner_name)}<br><small>${e(r.email)}${r.active ? '' : ' · disabled'}</small></td><td>${badge(r.status)}</td><td>${r.lead_count}</td><td>${r.open_reports || ''}</td><td>${e(fmt(r.created_at))}</td></tr>`).join('') || '<tr><td colspan="6">Nothing found.</td></tr>'}
</tbody></table></div>`;
  return shell({ title: 'Companies', body, user, csrf, active: 'companies', admin: true });
}
export function adminCompany({ c, owner, pageRow, reportsList, leadCount, user, csrf, msg }) {
  const body = `${flash(msg)}<p><a href="${BASE}/admin/">← All companies</a></p><div class="bar"><h1>${e(c.name)}</h1>${badge(c.status)}${c.flagged ? ' <span class="badge stopped">Flagged</span>' : ''}</div>
<div class="cards2"><div class="card"><h2>Details</h2><p>Address: ${c.status === 'live' ? `<a href="${pageUrl(c.slug)}" target="_blank" rel="noopener">/manufacturers/${e(c.slug)}/</a>` : `/manufacturers/${e(c.slug)}/`}<br>Category: ${e(categoryLabel(c.category))} · City: ${e(c.city)}<br>
Owner: ${e(owner.name)} · ${e(owner.email)} · ${e(owner.phone)}<br>Created: ${e(fmt(c.created_at))} · Last deploy: ${e(fmt(pageRow.deployed_at))}<br>Leads: ${leadCount}</p>
<p class="btns"><a class="btn ghost" href="${BASE}/admin/companies/${c.id}/preview" target="_blank" rel="noopener">View draft</a></p>${c.stop_reason ? `<p><b>Stop reason:</b> ${e(c.stop_reason)}</p>` : ''}</div>
<div class="card"><h2>Actions</h2>
${c.status !== 'stopped' ? `<form method="post" action="${BASE}/admin/companies/${c.id}/stop">${csrfField(csrf)}<label>Reason (the company sees this)<input name="reason" maxlength="300" required placeholder="e.g. Uses another brand's name"></label><button class="btn danger" type="submit">Stop this page now</button></form>`
    : `<form method="post" action="${BASE}/admin/companies/${c.id}/unstop">${csrfField(csrf)}<button class="btn" type="submit">Allow the page again</button><p class="muted">The page goes back to Not live; the company can Deploy again.</p></form>`}
<hr><form method="post" action="${BASE}/admin/companies/${c.id}/flag" class="inline">${csrfField(csrf)}<input type="hidden" name="on" value="${c.flagged ? 0 : 1}"><button class="btn ghost sm" type="submit">${c.flagged ? 'Remove flag' : 'Flag for review'}</button></form>
<form method="post" action="${BASE}/admin/companies/${c.id}/toggle-account" class="inline">${csrfField(csrf)}<button class="btn ghost sm" type="submit">${owner.active ? 'Disable login' : 'Enable login'}</button></form>
<form method="post" action="${BASE}/admin/companies/${c.id}/delete" class="inline" data-confirm="Delete ${e(c.name)}, its page, leads, pictures and the owner's account? This cannot be undone.">${csrfField(csrf)}<button class="btn ghost sm danger" type="submit">Delete everything</button></form></div></div>
<div class="card"><h2>Reports</h2>${reportsList.length ? `<div class="tw"><table><thead><tr><th>When</th><th>Reason</th><th>Message</th><th>Reporter</th><th>Status</th></tr></thead><tbody>${reportsList.map(r => `<tr><td>${e(fmt(r.created_at))}</td><td>${e(r.reason)}</td><td>${e(r.message)}</td><td>${e(r.reporter_email)}</td><td>${r.status === 'open' ? `<form method="post" action="${BASE}/admin/reports/${r.id}/close" class="inline">${csrfField(csrf)}<button class="linklike">Close</button></form>` : 'Closed'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No reports.</p>'}</div>`;
  return shell({ title: c.name, body, user, csrf, active: 'companies', admin: true });
}
export function adminReports({ rows, user, csrf }) {
  const body = `<div class="bar"><h1>Open reports</h1></div>${rows.length ? `<div class="tw"><table><thead><tr><th>When</th><th>Company</th><th>Reason</th><th>Message</th><th></th></tr></thead><tbody>
${rows.map(r => `<tr><td>${e(fmt(r.created_at))}</td><td><a href="${BASE}/admin/companies/${r.company_id}">${e(r.company_name)}</a></td><td>${e(r.reason)}</td><td>${e(r.message)}</td><td><form method="post" action="${BASE}/admin/reports/${r.id}/close" class="inline">${csrfField(csrf)}<button class="linklike">Close</button></form></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No open reports.</p>'}`;
  return shell({ title: 'Reports', body, user, csrf, active: 'reports', admin: true });
}
export function adminAudit({ rows, user, csrf }) {
  const body = `<div class="bar"><h1>Log</h1></div><div class="tw"><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Company</th><th>Details</th></tr></thead><tbody>
${rows.map(r => `<tr><td>${e(fmt(r.at))}</td><td>${e(r.actor_email || '-')}</td><td>${e(r.action)}</td><td>${r.company_id ? `<a href="${BASE}/admin/companies/${r.company_id}">${e(r.company_name || r.company_id)}</a>` : ''}</td><td><small>${e(r.detail_json === '{}' ? '' : r.detail_json)}</small></td></tr>`).join('')}</tbody></table></div>`;
  return shell({ title: 'Log', body, user, csrf, active: 'audit', admin: true });
}
