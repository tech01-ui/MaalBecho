// HTML for the Digital Catalog tool screens (server-rendered, no inline scripts). Brand: navy #12283d, orange #ed8136, cream #faf7f2.
// The frame (header, left menu, footer) comes from shell.mjs. Mobile first: see public/tools.css.
import { esc } from '../build/templates.mjs';
import { SITE_URL } from './config.mjs';
import { CATEGORIES } from './validate.mjs';
import { TEMPLATES, ACCENTS, LANGS, SECTION_TYPES, PROFILE_FIELDS, BG_OPTIONS, SEO_AREAS, SEO_INDEX, SAMPLE_TEXTS } from './sections.mjs';
import { layout, csrfField, avatarMenu, icon } from './shell.mjs';
import { GUIDE, TEAM_GUIDE } from './guide.mjs';
import { initials, avatarColor } from './avatar.mjs';
import { ago as L_ago } from './leads.mjs';

export { layout };
const flash = f => (f ? `<div class="flash ${f.type || 'ok'}" role="${f.type === 'err' ? 'alert' : 'status'}">${esc(f.text)}</div>` : '');
const errList = e => (e && e.length ? `<div class="flash err" role="alert"><strong>Please fix:</strong><ul>${e.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
const hp = `<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>`; // hidden trap field for bots

// ---------------------------------------------------------------- public pages
const MOCK = `<div class="mock" aria-hidden="true"><div class="mock-bar"><i></i><i></i><i></i></div><div class="mock-hero"><b>Steel pipes and fittings for builders</b><span>Sharma Steel Works, Pune</span><em>Get a quote</em></div>
<div class="mock-grid"><div></div><div></div><div></div></div><div class="mock-form"><i></i><i></i><i></i></div></div>`;

export function catalogHome({ user, csrf }) {
  const cta = user ? '/tools/app' : '/tools/signup';
  const feat = (ic, t, p) => `<article class="card"><span class="feat-ico">${icon(ic, 22)}</span><h3>${t}</h3><p class="muted">${p}</p></article>`;
  const body = `<section class="tool-hero"><div class="wrap"><div><div class="eyebrow">Free for manufacturers, distributors and wholesalers</div>
<h1>Make your catalog page in 5 minutes.</h1>
<p class="lead">Add your products and details, press Put online, and your company has its own page. Share it on WhatsApp, LinkedIn and Facebook, and buyers can send you enquiries.</p>
<div class="hero-actions"><a class="btn" href="${cta}">${user ? 'Open my page' : 'Make my page, it is free'} →</a><a class="btn secondary" href="#how">See how it works</a></div>
<p class="micro">Your page: <b>maalbecho.com/manufacturers/your-company/</b></p>
<ul class="trust"><li>No design skills needed</li><li>Works on every phone</li><li>Any language</li></ul></div>${MOCK}</div></section>
<section class="section" id="how"><div class="wrap"><div class="section-head"><div class="eyebrow">How it works</div><h2>Three easy steps</h2></div>
<div class="grid3"><article class="card"><span class="num">1</span><h3>Sign up</h3><p class="muted">Tell us your name, phone and company. It takes one minute.</p></article>
<article class="card"><span class="num">2</span><h3>Fill in your details</h3><p class="muted">Answer a few easy questions and add your products and photos. Your page is already filled in, so you only change what you want.</p></article>
<article class="card"><span class="num">3</span><h3>Put online and share</h3><p class="muted">Press one button. Your page is live. Share the link or the QR code and get enquiries.</p></article></div></div></section>
<section class="section alt"><div class="wrap"><div class="section-head"><div class="eyebrow">What you get</div><h2>Everything a buyer looks for</h2><p class="lead">Every page comes with the things that turn a visitor into an enquiry.</p></div>
<div class="grid3">${feat('inbox', 'Enquiry form', 'Buyers send their name and phone. You get an email at once and see every enquiry in your dashboard.')}${feat('share', 'Share and QR code', 'Ready buttons for WhatsApp, LinkedIn, Facebook and email, and a QR code for visiting cards and boxes.')}${feat('grid', 'Product cards', 'Show photos, details and prices. Each product has its own Enquire button.')}
${feat('edit', 'Your colour, your look', 'Choose your brand colour and a look. Change the top banner, sections and photos any time.')}${feat('user', 'Call and WhatsApp buttons', 'One tap for the buyer. They stay on screen while the buyer scrolls on a phone.')}${feat('home', 'Brochure (PDF)', 'We make a brochure from your page. Buyers give their name and phone, and you get a lead.')}</div></div></section>
<section class="section"><div class="wrap"><div class="cta-band"><h2>Ready to get more enquiries?</h2><p>Make your page now. It is free, and you can change everything later.</p><a class="btn" href="${cta}">${user ? 'Open my page' : 'Make my page, it is free'} →</a></div></div></section>`;
  return layout({ title: 'Make your catalog page in 5 minutes', body, user, csrf, robots: 'index,follow', path: '/tools/digital-catalog/' });
}

const authSide = (h, points) => `<div><div class="eyebrow" style="color:#f9b17b">Maalbecho Digital Catalog</div><h2>${h}</h2><ul class="ticks">${points.map(p => `<li>${p}</li>`).join('')}</ul></div>`;
const authPage = (title, body, side) => layout({ title, body: `<div class="auth"><aside class="auth-side">${side}</aside><div class="auth-main">${body}</div></div>` });
const SIDE_MAIN = authSide('Your own catalog page, in 5 minutes.', ['Free, with no design skills needed', 'Share on WhatsApp, LinkedIn and Facebook', 'Buyers send enquiries to your email', 'Looks good on every phone']);
const SIDE_BACK = authSide('Welcome back.', ['Edit your page any time', 'See new enquiries', 'Share your link and QR code']);

export function signup({ values = {}, errors, fields = {}, token }) {
  const v = k => esc(values[k] || '');
  // the message sits right under the field it is about; "email exists" gets links to log in or reset the password
  const msg = k => (fields[k] === 'exists'
    ? `<span class="field-err" id="err-${k}">An account with this ${k === 'email' ? 'email' : 'mobile number'} already exists. <a href="/tools/login">Log in</a> or <a href="/tools/forgot">get a new password</a>.</span>`
    : fields[k] ? `<span class="field-err" id="err-${k}">${esc(fields[k])}</span>` : '');
  const inv = k => (fields[k] ? ` aria-invalid="true" aria-describedby="err-${k}"` : '');
  const other = (errors || []).filter(e => !Object.values(fields).includes(e)); // problems that are not about one field (page expired, too many tries)
  const body = `<div class="card form-card"><h1>Make your page</h1><p class="muted">It is free and takes one minute. We ask the rest later.</p>
${other.length ? errList(other) : Object.keys(fields).length ? flash({ type: 'err', text: 'Please check the fields marked in red.' }) : ''}
<form method="post" action="/tools/signup" novalidate><input type="hidden" name="_ft" value="${esc(token)}">${hp}
<label class="${fields.name ? 'has-err' : ''}">Your name<input name="name" value="${v('name')}" autocomplete="name" required maxlength="80"${inv('name')}>${msg('name')}</label>
<label class="${fields.phone ? 'has-err' : ''}">Mobile number<input name="phone" value="${v('phone')}" type="tel" inputmode="tel" autocomplete="tel" required placeholder="98765 43210"${inv('phone')}>${msg('phone')}</label>
<label class="${fields.email ? 'has-err' : ''}">Email<input name="email" type="email" inputmode="email" value="${v('email')}" autocomplete="email" required maxlength="190"${inv('email')}><small class="muted">We send enquiries from buyers here.</small>${msg('email')}</label>
<label class="${fields.company ? 'has-err' : ''}">Company name<input name="company" value="${v('company')}" autocomplete="organization" required maxlength="80"${inv('company')}>${msg('company')}</label>
<label class="${fields.password ? 'has-err' : ''}">Password<span class="pw"><input name="password" type="password" autocomplete="new-password" required minlength="8" placeholder="At least 8 characters"${inv('password')}><button type="button" class="pw-show" data-showpw aria-label="Show password">Show</button></span>${msg('password')}</label>
<label class="check${fields.terms ? ' has-err' : ''}"><input type="checkbox" name="terms" value="1"${values.terms ? ' checked' : ''}${inv('terms')}> <span>I agree to the <a href="/tools/terms" target="_blank" rel="noopener">Rules</a> and the <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>, and I will only add true information.${msg('terms')}</span></label>
<button class="btn" type="submit">Create my page →</button></form>
<p class="micro center">Already have an account? <a href="/tools/login">Log in</a></p></div>`;
  return authPage('Sign up', body, SIDE_MAIN);
}

export function login({ error, token, email = '', notice, next = '' }) {
  const body = `<div class="card form-card narrow"><h1>Log in</h1>${notice ? flash({ text: notice }) : ''}${error ? flash({ type: 'err', text: error }) : ''}
<form method="post" action="/tools/login"><input type="hidden" name="_ft" value="${esc(token)}">${next ? `<input type="hidden" name="next" value="${esc(next)}">` : ''}
<label>Email or mobile number<input name="email" type="text" value="${esc(email)}" autocomplete="username" required autofocus placeholder="you@company.com or 98765 43210"></label>
<label>Password<span class="pw"><input name="password" type="password" autocomplete="current-password" required><button type="button" class="pw-show" data-showpw aria-label="Show password">Show</button></span></label>
<button class="btn" type="submit">Log in</button></form>
<p class="micro center"><a href="/tools/forgot">Forgot your password?</a> · <a href="/tools/signup">Make a page</a></p></div>`;
  return authPage('Log in', body, SIDE_BACK);
}

export function forgot({ token, sent, error }) {
  const body = `<div class="card form-card narrow"><h1>Forgot your password?</h1>
${sent ? flash({ text: 'If that email has an account, we have sent a link to choose a new password. It works for 1 hour.' }) : `${error ? flash({ type: 'err', text: error }) : ''}<p class="muted">Enter your email. We will send you a link.</p>
<form method="post" action="/tools/forgot"><input type="hidden" name="_ft" value="${esc(token)}">${hp}<label>Email<input name="email" type="email" required autofocus></label><button class="btn" type="submit">Send link</button></form>`}
<p class="micro center"><a href="/tools/login">Back to log in</a></p></div>`;
  return authPage('Forgot password', body, SIDE_BACK);
}

export function reset({ token, formToken, errors }) {
  const body = `<div class="card form-card narrow"><h1>Choose a new password</h1>${errList(errors)}
<form method="post" action="/tools/reset"><input type="hidden" name="_ft" value="${esc(formToken)}"><input type="hidden" name="token" value="${esc(token)}">
<label>New password<input name="password" type="password" autocomplete="new-password" required minlength="8" autofocus placeholder="At least 8 characters"></label>
<label>New password again<input name="password2" type="password" autocomplete="new-password" required minlength="8"></label>
<button class="btn" type="submit">Save password</button></form></div>`;
  return authPage('New password', body, SIDE_BACK);
}

export const message = (title, text, { user, csrf, link } = {}) =>
  layout({ title, user, csrf, body: `<div class="wrap" style="padding-top:48px;padding-bottom:64px"><div class="card form-card narrow center"><h1>${esc(title)}</h1><p>${esc(text)}</p>${link ? `<p><a class="btn" href="${esc(link[0])}">${esc(link[1])}</a></p>` : ''}</div></div>` });

// ---------------------------------------------------------------- dashboard
export function dashboard({ user, csrf, company, msg, check, hasDraft, deploy, stats, newLeads }) {
  const url = `${SITE_URL}/manufacturers/${company.slug}/`;
  const statusBadge = `<span class="badge ${company.status}">${company.status === 'live' ? 'Live' : company.status === 'stopped' ? 'Stopped' : 'Draft'}</span>`;
  const pageCard = `<div class="card"><h2>Your page</h2><p class="addr">${esc(url)}</p>
${company.status === 'live' ? `<p class="ok-line">Your page is live.${deploy?.changed ? ' <strong>You have changes that are not live yet.</strong> Open the editor and press "Update live page".' : ''}</p>
<p class="actions"><a class="btn" href="${esc(url)}" target="_blank" rel="noopener">View live page ↗</a><a class="btn secondary" href="/tools/share">Share…</a><button type="button" class="btn secondary" data-copy="${esc(url)}">Copy link</button>
<form method="post" action="/tools/unpublish" class="inline" data-confirm="Take your page offline? Nobody will be able to open it until you put it online again. Your changes are kept.">${csrfField(csrf)}<button type="submit" class="linklike danger">Take offline</button></form></p>`
 : company.status === 'stopped' ? '<p class="muted">This page was stopped by Maalbecho. Please contact us to turn it on again.</p>'
 : '<p class="muted">Your page is not live yet. Fill in your details, then press Deploy.</p>'}</div>`;
  const statsCard = company.status === 'live' && stats ? `<div class="card"><h2>Last 30 days</h2><div class="statrow"><div><b>${stats.views}</b><span>visits</span></div><div><b>${stats.calls + stats.whatsapp}</b><span>call and WhatsApp taps</span></div><div><b>${stats.leads}</b><span>enquiries</span></div><div><b>${stats.downloads}</b><span>brochure downloads</span></div></div>
${stats.sources.length ? `<p class="micro">Where visitors came from: ${stats.sources.map(r => `${esc(r.source)} (${r.n})`).join(', ')}</p>` : ''}</div>` : '';
  const enqCard = hasDraft ? `<div class="card"><h2>Enquiries</h2><p>${newLeads ? `<strong>${newLeads} new</strong> ${newLeads === 1 ? 'enquiry is' : 'enquiries are'} waiting for you.` : 'No new enquiries.'}</p><p class="actions"><a class="btn secondary" href="/tools/leads">See all enquiries</a></p></div>` : '';
  const readyCard = hasDraft ? `<div class="card"><h2>Your page is ${check.percent}% ready</h2><div class="meter" role="img" aria-label="${check.percent} percent ready"><i style="width:${check.percent}%"></i></div>
<ul class="todo">${check.items.map(i => `<li class="${i.done ? 'done' : ''}">${esc(i.label)}${i.done ? '' : ` <em class="tag ${i.required ? 'need' : 'opt'}">${i.required ? 'Needed' : 'Optional'}</em> <small>${esc(i.hint)}</small>`}</li>`).join('')}</ul>
<p class="actions"><a class="btn" href="/tools/editor">Edit my page →</a> <a class="btn secondary" href="/tools/preview" target="_blank" rel="noopener">See preview</a></p><p class="micro" style="margin:12px 0 0">Items marked <b>Needed</b> must be done before your page can go online. Not sure how? <a href="/tools/help#deploy">Read the guide</a>.</p></div>`
    : `<div class="card"><h2>Let us set up your page</h2><p>Answer a few easy questions. It takes about 5 minutes. Then you can change anything you like.</p><p class="actions"><a class="btn" href="/tools/setup">Start the quick setup →</a></p></div>`;
  const body = `${flash(msg)}
${user.verified ? '' : `<div class="flash warn" role="status"><strong>Confirm your email.</strong> We sent a link to ${esc(user.email)}. Your page can go online only after you confirm. Not in your inbox? Check Spam and Promotions.
<form method="post" action="/tools/resend" class="inline">${csrfField(csrf)}<button type="submit" class="linklike">Send the link again</button></form> · <a href="/tools/profile#email">Wrong email? Change it</a></div>`}
<div class="bar"><h1>${esc(company.name)}</h1>${statusBadge}</div>
<div class="dash-grid"><div class="dash-col">${pageCard}${statsCard}${enqCard}</div><div class="dash-col">${readyCard}</div></div>`;
  return layout({ title: 'My page', body, user, csrf, mode: 'app', active: 'app' });
}

// ---------------------------------------------------------------- profile
export function profile({ user, csrf, company, msg, errors = [], values = {}, section = '' }) {
  const v = (k, d = '') => esc(values[k] ?? d);
  const err = s => (section === s ? errList(errors) : '');
  const body = `${flash(msg)}<div class="bar"><h1>Profile</h1></div>
<div class="card"><div class="avatar-row"><span class="avatar lg" style="background:${avatarColor(user.name)}" aria-hidden="true">${esc(initials(user.name))}</span><div><b>${esc(user.name)}</b><small>${esc(user.email)} · ${user.verified ? 'email confirmed' : 'email not confirmed'}</small></div></div>
<p class="muted" style="margin:0">Your company: <b>${esc(company.name)}</b>. To change its details (logo, phone, address) open <a href="/tools/editor">the editor</a> and choose <b>Company details</b>.</p></div>
<div class="profile-grid">
<div class="card"><h2>Your details</h2>${err('details')}<form method="post" action="/tools/profile">${csrfField(csrf)}
<label>Your name<input name="name" value="${v('name', user.name)}" maxlength="80" autocomplete="name" required></label>
<label>Phone number<input name="phone" type="tel" value="${v('phone', user.phone)}" autocomplete="tel" required></label>
<button class="btn" type="submit">Save details</button></form></div>
<div class="card"><h2>Email address</h2>${err('email')}<p class="muted">Your email is <b>${esc(user.email)}</b>. If you change it, we send a link to the new address, and you confirm it again.</p>
<form method="post" action="/tools/profile/email">${csrfField(csrf)}<label>New email<input name="email" type="email" value="${v('newEmail')}" autocomplete="email" required maxlength="190"></label>
<label>Your password (to be sure it is you)<input name="current" type="password" autocomplete="current-password" required></label><button class="btn secondary" type="submit">Change email</button></form></div>
<div class="card"><h2>Password</h2>${err('password')}<form method="post" action="/tools/profile/password">${csrfField(csrf)}
<label>Current password<input name="current" type="password" autocomplete="current-password" required></label>
<label>New password<input name="next" type="password" autocomplete="new-password" required minlength="8" placeholder="At least 8 characters"></label>
<label>New password again<input name="next2" type="password" autocomplete="new-password" required minlength="8"></label>
<button class="btn secondary" type="submit">Change password</button></form><p class="micro">After you change it, you are logged out everywhere and log in again.</p></div></div>`;
  return layout({ title: 'Profile', body, user, csrf, mode: 'app', active: 'profile' });
}

// ---------------------------------------------------------------- quick setup (4 short screens)
const upload = (name, label, help = '') => `<div class="up"><span class="up-label">${esc(label)}</span>${help ? `<small class="muted">${esc(help)}</small>` : ''}
<div class="up-row"><img class="up-thumb" alt="" hidden><button type="button" class="btn secondary sm up-btn">Choose a photo</button><button type="button" class="linklike up-del" hidden>Remove</button><input type="file" class="up-file" accept="image/jpeg,image/png,image/webp,image/gif" hidden><span class="up-msg" role="status"></span></div>
<input type="hidden" name="${name}"></div>`;
const productRow = n => `<div class="prod"><b class="prod-n">Product ${n}</b><div class="row2"><label>Product name<input name="pname" maxlength="80" autocomplete="off"></label><label>Short details (optional)<input name="pdesc" maxlength="300" autocomplete="off"></label></div>${upload('pimage', 'Photo of the product')}</div>`;

export function setup({ user, csrf, company, account }) {
  const body = `<div class="wiz" id="wiz" data-csrf="${esc(csrf)}" data-who="${esc(company.id)}">
<div class="wiz-top"><div class="wiz-bar"><i id="wizBar"></i></div><span id="wizCount">Step 1 of 4</span></div>
<p class="micro center">Need help? <a href="/tools/help#setup" target="_blank" rel="noopener">Read the guide for this step</a></p>
<form id="wizForm" class="card" novalidate>
<section class="wiz-step" data-step="1"><h1>About your company</h1><p class="muted">This builds the top of your page.</p>
<label>Company name<input name="name" value="${esc(company.name)}" maxlength="80" required></label>
<label>What does your company do? <small class="muted">(optional)</small><select name="category" id="wizCat"><option value="">Choose…</option>${CATEGORIES.map(c => `<option${company.category === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
<label>What do you make or sell? <small class="muted">One line. Example: Steel pipes and fittings for builders.</small><input name="tagline" id="wizTag" maxlength="120" required></label>
<div class="tag-ideas" id="tagIdeas" hidden><small class="muted">Ideas (tap one, then change it):</small><div class="chips" id="tagChips"></div></div>
<div class="row2"><label>City<input name="city" value="${esc(company.city)}" maxlength="60" autocomplete="address-level2"></label><label>State<input name="state" value="${esc(company.state)}" maxlength="60" autocomplete="address-level1"></label></div>
${upload('logo', 'Your logo (optional)')}${upload('heroImage', 'A main photo for the top of the page (optional)', 'Your factory, your best product or your team.')}
<label>Tell your story in a few lines (optional)<textarea name="about" rows="4" maxlength="3000"></textarea></label>
<label>Language of your page<select name="lang">${LANGS.map(l => `<option value="${l[0]}">${esc(l[1])}</option>`).join('')}</select><small class="muted">Write your text in any language. This helps phones and search engines read it.</small></label></section>
<section class="wiz-step" data-step="2" hidden><h1>Your products</h1><p class="muted">Add 3 to 6 products. You can add more later.</p>
<div id="prodRows">${[1, 2, 3].map(productRow).join('')}</div><button type="button" class="btn secondary sm" id="addProd">+ Add another product</button>
<template id="prodTpl">${productRow('#')}</template></section>
<section class="wiz-step" data-step="3" hidden><h1>How can buyers reach you?</h1><p class="muted">Buyers will see these on your page. Enquiries are sent to your email.</p>
<div class="row2"><label>Phone number<input name="phone" type="tel" value="${esc(account.phone)}" maxlength="20"></label><label>WhatsApp number<input name="whatsapp" type="tel" value="${esc(account.phone)}" maxlength="20"></label></div>
<label>Email for enquiries<input name="email" type="email" value="${esc(account.email)}" maxlength="190"></label>
<label>Street address (optional)<input name="address" maxlength="200"></label></section>
<section class="wiz-step" data-step="4" hidden><h1>Choose a look</h1><p class="muted">You can change this any time.</p>
<fieldset class="choices"><legend>Look</legend>${TEMPLATES.map((t, n) => `<label class="choice"><input type="radio" name="template" value="${t[0]}"${n ? '' : ' checked'}><span><b>${esc(t[1])}</b><small>${esc(t[2])}</small></span></label>`).join('')}</fieldset>
<fieldset class="swatches"><legend>Colour</legend>${ACCENTS.map((a, n) => `<label class="swatch" title="${esc(a[1])}"><input type="radio" name="accent" value="${a[0]}"${n ? '' : ' checked'}><span style="background:${a[0]}"></span><small>${esc(a[1])}</small></label>`).join('')}</fieldset>
<div class="own-colour"><label>Or use your own brand colour<span class="own-row"><input type="color" id="ownColor" value="#1d5fa8" aria-label="Pick your own colour"><input type="text" id="ownHex" maxlength="7" placeholder="#1d5fa8" autocomplete="off" aria-label="Colour code"></span></label></div></section>
<div class="flash err" id="wizErr" role="alert" hidden></div>
<div class="wiz-nav"><button type="button" class="btn secondary" id="wizBack" hidden>← Back</button><button type="button" class="linklike" id="wizSkip" hidden>Skip for now</button><button type="button" class="btn" id="wizNext">Next →</button></div>
</form></div>`;
  return layout({ title: 'Quick setup', body, user, csrf, css: '/tools/assets/wizard.css', script: '/tools/assets/wizard.js' });
}

// ---------------------------------------------------------------- editor
const jsonScript = (id, v) => `<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')}</script>`;

export function editor({ user, csrf, company, doc, check, html, deploy, savedAt }) {
  const boot = { csrf, html, deploy, savedAt, company: { name: company.name, slug: company.slug, status: company.status }, email: user.email, doc, checklist: check,
    schema: { samples: SAMPLE_TEXTS, types: SECTION_TYPES, templates: TEMPLATES, accents: ACCENTS, langs: LANGS, profile: PROFILE_FIELDS, bgs: BG_OPTIONS, areas: SEO_AREAS, index: SEO_INDEX } };
  const body = `<div class="ed" id="ed">
<div class="ed-bar"><a class="ed-back" href="/tools/app">← My page</a><strong class="ed-name">${esc(company.name)}</strong><span class="ed-status" id="edStatus" role="status" aria-live="polite">Saved</span>
<button type="button" class="ed-check" id="edCheck" aria-expanded="false"><span class="meter sm"><i id="edMeter" style="width:${check.percent}%"></i></span><span id="edPct">${check.percent}%</span> ready</button>
<span class="ed-seg" role="group" aria-label="Preview size"><button type="button" data-w="desktop" aria-pressed="true">Computer</button><button type="button" data-w="mobile" aria-pressed="false">Phone</button></span>
<a class="btn secondary sm ed-fullprev" href="/tools/preview" target="_blank" rel="noopener">Open full preview ↗</a>
<a class="ed-helplink" href="/tools/help#editor" target="_blank" rel="noopener" title="Help guide (opens in a new tab)" aria-label="Help guide (opens in a new tab)">${icon('help', 20)}<span>Help</span></a>
<a class="btn secondary sm" id="edLive" href="${esc(deploy.url)}" target="_blank" rel="noopener" hidden>View live page ↗</a>
<form method="post" action="/tools/revert" class="inline" id="edRevert" data-confirm="Throw away your changes and go back to the live version of your page?" hidden>${csrfField(csrf)}<button type="submit" class="linklike danger">Discard changes</button></form>
<button type="button" class="btn sm" id="edDeploy">Put online</button>${avatarMenu(user, csrf)}</div>
<div class="ed-tabs" role="tablist"><button type="button" role="tab" data-m="edit" aria-selected="true">Edit</button><button type="button" role="tab" data-m="view" aria-selected="false">Preview</button></div>
<div class="ed-main"><aside class="ed-panel" id="edPanel" aria-label="Page editor"></aside>
<div class="ed-view"><div class="ed-frame" id="edFrameWrap"><iframe id="edFrame" title="Preview of your page" sandbox="allow-same-origin"></iframe></div></div></div>
<div class="ed-todo" id="edTodo" hidden></div>
<dialog id="edDeployDlg" class="ed-dialog"><div id="edDeployAsk"><h2>Put your page online?</h2><p>Anyone will be able to open it at:</p><p class="addr" id="edDeployUrl"></p>
<p class="ed-dlg-actions"><button type="button" class="btn" id="edDeployGo">Put online now</button><button type="button" class="btn secondary" id="edDeployNo">Not yet</button></p></div>
<div id="edDeployDone" hidden><h2>Your page is live!</h2><p>Share this link with your buyers:</p><p class="addr" id="edDeployLink"></p>
<p class="ed-dlg-actions"><a class="btn" id="edDeployOpen" href="#" target="_blank" rel="noopener">Open my page ↗</a><a class="btn secondary" href="/tools/share">Share…</a><button type="button" class="btn secondary" id="edDeployCopy">Copy link</button><button type="button" class="linklike" id="edDeployClose">Close</button></p></div></dialog>
<dialog id="edAdd" class="ed-dialog"><h2>Add a section</h2><div id="edAddList" class="ed-addlist"></div><p><button type="button" class="linklike" id="edAddClose">Close</button></p></dialog>
</div>${jsonScript('boot', boot)}`;
  return layout({ title: 'Edit my page', body, user, csrf, css: '/tools/assets/editor.css', script: '/tools/assets/editor.js', bare: true });
}

// ---------------------------------------------------------------- enquiries
const digitsOf = s => String(s || '').replace(/\D/g, '');
const waHref = (n, text = '') => { let d = digitsOf(n); if (d.length === 10) d = '91' + d; return `https://wa.me/${d}${text ? `?text=${encodeURIComponent(text)}` : ''}`; };
const when = d => new Date(String(d).replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const whenFull = d => new Date(String(d).replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const chip = s => `<span class="chip src-${esc(String(s).replace(/[^a-z0-9_-]/gi, ''))}">${esc(s)}</span>`;
const dot = (name, cls = '') => `<span class="avatar${cls}" style="background:${avatarColor(name)}" aria-hidden="true">${esc(initials(name))}</span>`;

/** One enquiry as a pop-up: everything the buyer sent, quick ways to answer, a status and a private note. */
function leadDialog({ r, prev, next, csrf, company, STATUSES, back }) {
  const hello = `Hi ${r.name}, this is ${company.name}. Thank you for your enquiry${r.product ? ` about ${r.product}` : ''}.`;
  const mail = r.email ? `mailto:${encodeURIComponent(r.email).replace(/%40/g, '@')}?subject=${encodeURIComponent(`Your enquiry${r.product ? ` about ${r.product}` : ''}`)}&body=${encodeURIComponent(`Hi ${r.name},\n\nThank you for your enquiry.\n\n`)}` : '';
  const ago = L_ago(r.created_at);
  return `<dialog class="lead-dlg" id="lead-${r.id}" aria-labelledby="lead-t-${r.id}"><div class="lead-box">
<header class="lead-top">${dot(r.name, ' lg')}<div class="lead-title"><h2 id="lead-t-${r.id}">${esc(r.name)}</h2><small>${esc(whenFull(r.created_at))}${ago ? ` · ${esc(ago)}` : ''}</small></div><button type="button" class="lead-x" data-close aria-label="Close">${icon('x', 20)}</button></header>
<div class="lead-grid">
<div class="lead-card"><span class="lab">Phone</span><b>${esc(r.phone)}</b><div class="lead-acts"><a class="btn sm" href="tel:${esc(r.phone)}">${icon('phone', 16)} Call</a><a class="btn sm wa" href="${esc(waHref(r.phone, hello))}" target="_blank" rel="noopener">${icon('wa', 16)} WhatsApp</a><button type="button" class="btn sm secondary" data-copy="${esc(r.phone)}">${icon('copy', 16)} Copy</button></div></div>
<div class="lead-card"><span class="lab">Email</span>${r.email ? `<b>${esc(r.email)}</b><div class="lead-acts"><a class="btn sm secondary" href="${esc(mail)}">${icon('mail', 16)} Reply by email</a><button type="button" class="btn sm secondary" data-copy="${esc(r.email)}">${icon('copy', 16)} Copy</button></div>` : '<b class="muted">Not given</b>'}</div>
<div class="lead-card"><span class="lab">Interested in</span><b>${r.product ? esc(r.product) : 'General enquiry'}</b></div>
<div class="lead-card"><span class="lab">Came from</span><b>${chip(r.source)}</b></div></div>
<div class="lead-msg"><span class="lab">Message</span>${r.message ? `<p>${esc(r.message).replace(/\n/g, '<br>')}</p>` : '<p class="muted">The buyer did not write a message.</p>'}</div>
<div class="lead-forms"><form method="post" action="/tools/leads/${r.id}/status" class="lead-status-form">${csrfField(csrf)}<input type="hidden" name="back" value="${esc(back)}"><label>Status<select name="status" class="st ${r.status}" data-autosubmit>${STATUSES.map(s => `<option value="${s[0]}"${r.status === s[0] ? ' selected' : ''}>${esc(s[1])}</option>`).join('')}</select></label></form>
<form method="post" action="/tools/leads/${r.id}/note" class="lead-note-form">${csrfField(csrf)}<input type="hidden" name="back" value="${esc(back)}"><label>Private note <small>(only you can see it)</small><textarea name="note" rows="3" maxlength="2000" placeholder="For example: called on Monday, wants a quote for 500 pieces">${esc(r.note || '')}</textarea></label><button class="btn sm" type="submit">Save note</button></form></div>
<footer class="lead-foot"><form method="post" action="/tools/leads/${r.id}/delete" class="inline" data-confirm="Delete this enquiry? This cannot be undone.">${csrfField(csrf)}<input type="hidden" name="back" value="${esc(back.replace(/[?&]view=\d+/, ''))}"><button type="submit" class="linklike danger">${icon('trash', 16)} Delete</button></form>
<span class="grow"></span>${prev ? `<button type="button" class="btn sm secondary" data-open="lead-${prev}">${icon('left', 16)} Previous</button>` : ''}${next ? `<button type="button" class="btn sm secondary" data-open="lead-${next}">Next ${icon('right', 16)}</button>` : ''}</footer>
</div></dialog>`;
}

export function leads({ user, csrf, company, data, status, search, STATUSES, source = '', range = '', sources = [], ranges = [], summary: sm = { total: 0, new: 0, week: 0, won: 0, winRate: 0 } }) {
  const qs = (o = {}) => { const p = new URLSearchParams(); const v = { status, q: search, source, range, ...o }; for (const k of Object.keys(v)) if (v[k]) p.set(k, v[k]); const s = p.toString(); return '/tools/leads' + (s ? '?' + s : ''); };
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  const filtered = !!(status || search || source || range);
  const tab = (key, label, n) => `<a class="ltab${status === key ? ' on' : ''}" href="${qs({ status: key, page: '' })}">${esc(label)} <span>${n}</span></a>`;
  const back = qs({ page: data.page > 1 ? data.page : '' });
  const csvHref = qs().replace('/tools/leads', '/tools/leads.csv');
  const stat = (n, l, extra = '') => `<div class="lead-stat"><b>${n}</b><span>${l}</span>${extra}</div>`;
  const rows = data.rows;
  const body = `<div class="bar"><h1>Enquiries</h1>${sm.total ? `<a class="btn secondary sm" href="${esc(csvHref)}" title="Opens in Excel or Google Sheets">${filtered ? 'Download these as CSV' : 'Download CSV'}</a>` : ''}</div>
${sm.total ? `<div class="lead-stats">${stat(sm.total, 'enquiries in all')}${stat(sm.new, sm.new === 1 ? 'new, waiting for you' : 'new, waiting for you')}${stat(sm.week, 'in the last 7 days')}${stat(sm.won, 'won', sm.total ? `<small class="muted"> ${sm.winRate}% of all</small>` : '')}</div>` : ''}
<div class="ltabs">${tab('', 'All', total)}${STATUSES.map(s => tab(s[0], s[1], data.counts[s[0]] || 0)).join('')}</div>
<form class="lead-filters" method="get" action="/tools/leads"><input type="hidden" name="status" value="${esc(status)}">
<input name="q" value="${esc(search)}" placeholder="Search name, phone, email, product or message" aria-label="Search enquiries">
<select name="source" aria-label="Where it came from" data-autosubmit><option value="">All sources</option>${sources.map(s => `<option value="${esc(s)}"${source === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
<select name="range" aria-label="Time period" data-autosubmit>${ranges.map(r => `<option value="${r[0]}"${String(range) === r[0] ? ' selected' : ''}>${esc(r[1])}</option>`).join('')}</select>
<button class="btn secondary sm" type="submit">Search</button>${filtered ? `<a class="linklike" href="/tools/leads">Clear filters</a>` : ''}</form>
${rows.length ? `<div class="lead-list"><div class="lead-head" aria-hidden="true"><span>Buyer</span><span>Interested in</span><span>Received</span><span>Status</span><span></span></div>
${rows.map(r => `<div class="lead-row${r.status === 'new' ? ' is-new' : ''}">
<div class="lead-who">${dot(r.name)}<div><b>${esc(r.name)}</b><small>${esc(r.phone)}</small></div></div>
<div class="lead-want"><b>${r.product ? esc(r.product) : 'General enquiry'}</b>${r.message ? `<span>${esc(r.message)}</span>` : ''}</div>
<div class="lead-meta">${chip(r.source)}<time datetime="${esc(String(r.created_at).replace(' ', 'T'))}Z">${esc(L_ago(r.created_at) || when(r.created_at))}<small>${esc(when(r.created_at))}</small></time></div>
<div class="lead-status"><form method="post" action="/tools/leads/${r.id}/status" class="inline">${csrfField(csrf)}<input type="hidden" name="back" value="${esc(back)}"><select name="status" class="st ${r.status}" aria-label="Status of the enquiry from ${esc(r.name)}" data-autosubmit>${STATUSES.map(s => `<option value="${s[0]}"${r.status === s[0] ? ' selected' : ''}>${esc(s[1])}</option>`).join('')}</select><noscript><button type="submit" class="linklike">Save</button></noscript></form></div>
<div class="lead-rowacts"><button type="button" class="btn sm secondary" data-open="lead-${r.id}">${icon('eye', 16)} View</button><a class="icon-btn" href="tel:${esc(r.phone)}" title="Call" aria-label="Call ${esc(r.name)}">${icon('phone', 18)}</a><a class="icon-btn wa" href="${esc(waHref(r.phone, `Hi ${r.name}, this is ${company.name}. Thank you for your enquiry${r.product ? ` about ${r.product}` : ''}.`))}" target="_blank" rel="noopener" title="WhatsApp" aria-label="WhatsApp ${esc(r.name)}">${icon('wa', 18)}</a></div></div>`).join('')}</div>
${data.pages > 1 ? `<p class="pager">${data.page > 1 ? `<a href="${qs({ page: data.page - 1 })}">← Newer</a>` : ''} Page ${data.page} of ${data.pages} (${data.total} enquiries) ${data.page < data.pages ? `<a href="${qs({ page: data.page + 1 })}">Older →</a>` : ''}</p>` : ''}
${rows.map((r, i) => leadDialog({ r, prev: rows[i - 1]?.id, next: rows[i + 1]?.id, csrf, company, STATUSES, back: `${back}${back.includes('?') ? '&' : '?'}view=${r.id}` })).join('')}`
  : `<div class="card center"><h2>${filtered ? 'No enquiries match' : 'No enquiries yet'}</h2><p class="muted">${filtered ? 'Try different words, or clear the filters.' : company.status === 'live' ? 'Share your page. New enquiries appear here and we email you each one.' : 'Put your page online and share it. New enquiries appear here and we email you each one.'}</p>
<p><a class="btn" href="${filtered ? '/tools/leads' : company.status === 'live' ? '/tools/share' : '/tools/editor'}">${filtered ? 'Clear filters' : company.status === 'live' ? 'Share my page' : 'Open the editor'}</a></p></div>`}`;
  return layout({ title: 'Enquiries', body, user, csrf, mode: 'app', active: 'leads' });
}

// ---------------------------------------------------------------- share
export function share({ user, csrf, company, url, channels, text, brochure, msg = '', addressError = '', slugValue }) {
  const live = company.status === 'live';
  const addressCard = `<div class="card" id="address"><h2>Your page address</h2>${addressError ? flash({ type: 'err', text: addressError }) : ''}
<form method="post" action="/tools/share/address" class="addr-form">${csrfField(csrf)}<label for="slug">maalbecho.com/manufacturers/</label>
<div class="addr-row"><input id="slug" name="slug" value="${esc(slugValue ?? company.slug)}" maxlength="70" required autocomplete="off" spellcheck="false"${addressError ? ' aria-invalid="true"' : ''}><button class="btn secondary" type="submit">Save address</button></div></form>
<p class="micro">Use English letters, numbers and dashes, for example <b>sharma-steel-works</b>. ${live ? 'Your old link keeps working: it sends people to the new address. Your QR code changes, so print the new one.' : 'Choose it now, before you put your page online.'}</p></div>`;
  if (!live) return layout({ title: 'Share my page', user, csrf, mode: 'app', active: 'share', body: `${flash(msg ? { text: msg } : null)}<div class="card center" style="max-width:520px"><h1>Put your page online first</h1><p>You can share your page after you press Put online in the editor.</p><p><a class="btn" href="/tools/editor">Open the editor</a></p></div>${addressCard}` });
  const body = `${flash(msg ? { text: msg } : null)}<div class="bar"><h1>Share your page</h1></div>
<div class="card"><h2>Your link</h2><p class="addr">${esc(url)}</p><p class="actions"><button type="button" class="btn" data-copy="${esc(url)}">Copy link</button><a class="btn secondary" href="${esc(url)}" target="_blank" rel="noopener">Open my page ↗</a></p>
<p class="micro">Each button below adds a small tag to the link, so your page statistics show which one brought visitors.</p></div>
<div class="card"><h2>Send it to buyers</h2><div class="sharegrid">${channels.map(c => `<a class="sharebtn" href="${esc(c.href)}" target="_blank" rel="noopener"><b>${esc(c.label)}</b><small>${esc(c.hint)}</small></a>`).join('')}</div>
<p class="micro">Message we suggest: <em>${esc(text)}</em></p></div>
<div class="card qrcard"><div><h2>QR code</h2><p>Print it on visiting cards, boxes, banners or your shop door. Buyers scan it with their phone camera.</p>
<p class="actions"><a class="btn" href="/tools/qr.png" download="${esc(company.slug)}-qr.png">Download PNG</a><a class="btn secondary" href="/tools/qr.svg" download="${esc(company.slug)}-qr.svg">Download SVG (for printers)</a></p></div>
<img src="/tools/qr.svg" alt="QR code of your page" width="180" height="180"></div>
${brochure ? `<div class="card"><h2>Brochure (PDF)</h2><p>Buyers can download a brochure made from your page. They give their name and phone first, and you get them as enquiries.</p><p><a class="btn secondary" href="/tools/brochure.pdf" target="_blank" rel="noopener">See my brochure ↗</a></p></div>` : ''}`;
  return layout({ title: 'Share my page', body: body + addressCard, user, csrf, mode: 'app', active: 'share' });
}

// ---------------------------------------------------------------- tools hub, terms
export function hub({ user, csrf }) {
  const body = `<section class="tool-hero"><div class="wrap"><div><div class="eyebrow">Free tools by Maalbecho</div><h1>Free tools for manufacturers, distributors and wholesalers.</h1>
<p class="lead">Simple tools that help you get found, get enquiries and grow your sales. No design or technical skills needed.</p>
<div class="hero-actions"><a class="btn" href="${user ? '/tools/app' : '/tools/signup'}">${user ? 'Open my page' : 'Make my free catalog page'} →</a><a class="btn secondary" href="/tools/digital-catalog/">See how it works</a></div></div>${MOCK}</div></section>
<section class="section"><div class="wrap"><div class="section-head"><div class="eyebrow">Our tools</div><h2>Pick a tool and start</h2></div>
<div class="grid3"><article class="card toolcard"><span class="pill">Ready to use</span><h3>Digital Catalog</h3><p class="muted">Make your own catalog page in 5 minutes. Add your products, press Put online, and share the link on WhatsApp, LinkedIn and Facebook. Buyers can send you enquiries.</p>
<p><a class="btn" href="/tools/digital-catalog/">See how it works →</a></p></article>
<article class="card toolcard soon"><span class="pill">More on the way</span><h3>What should we build next?</h3><p class="muted">Tell us which tool would help your business most. We read every message.</p><p><a class="btn secondary" href="/#enquire">Tell us</a></p></article></div></div></section>`;
  return layout({ title: 'Free tools for manufacturers', body, user, csrf, robots: 'index,follow', path: '/tools/', desc: 'Free tools by Maalbecho for manufacturers, distributors and wholesalers: make a catalog page, share it and get enquiries.' });
}

export function terms({ user, csrf }) {
  const body = `<div class="card legal"><h1>Rules for company pages</h1><p class="muted">Simple rules for the Maalbecho Digital Catalog. Please read them before you make a page.</p>
<h2>What we give you</h2><p>A free page for your company at maalbecho.com/manufacturers/your-company/, an editor, an enquiry form, and tools to share your page. We may change or improve the tool over time.</p>
<h2>What you promise</h2><ul><li>Everything on your page is true and belongs to you. You have the right to use the photos, names and logos you add.</li><li>You will not copy another company or brand, or pretend to be someone else.</li><li>You will not add anything illegal, offensive, misleading or harmful, and no spam or scams.</li><li>You will look after your password.</li></ul>
<h2>What we may do</h2><p>We may take a page offline, or block an account, if it breaks these rules or someone reports a real problem. We will tell you why. Your draft is kept. We may also remove pages that stay unused for a long time.</p>
<h2>Enquiries and privacy</h2><p>Enquiries sent through your page belong to you. We store them so you can see them, and we email them to you. Please use them only to answer the buyer. See our <a href="/privacy.html">Privacy Policy</a> for how we handle personal data.</p>
<h2>No promises about sales</h2><p>We cannot promise how many visitors or enquiries you will get. The tool is given as it is, and we are not responsible for deals you make with buyers.</p>
<h2>Questions</h2><p>Use the "Report this page" link on any page, or contact Maalbecho through <a href="/#enquire">the enquiry form</a>.</p></div>`;
  return layout({ title: 'Rules for company pages', body: `<div class="wrap" style="padding-top:36px;padding-bottom:56px">${body}</div>`, user, csrf, robots: 'index,follow', path: '/tools/terms' });
}

// ---------------------------------------------------------------- admin (Maalbecho team)
const adminTabs = active => `<div class="ltabs"><a class="ltab${active === 'companies' ? ' on' : ''}" href="/tools/admin">Companies</a><a class="ltab${active === 'leads' ? ' on' : ''}" href="/tools/admin/leads">Enquiries</a><a class="ltab${active === 'reports' ? ' on' : ''}" href="/tools/admin/reports">Reports</a></div>`;
const dt = d => (d ? new Date(String(d).replace(' ', 'T') + 'Z').toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }) : '');
const badge = s => `<span class="badge ${s}">${s === 'live' ? 'Live' : s === 'stopped' ? 'Stopped' : s === 'blocked' ? 'Blocked' : 'Draft'}</span>`;

export function adminHome({ user, csrf, ov, data, status, search, audits, msg }) {
  const qs = (o = {}) => { const p = new URLSearchParams(); const v = { status, q: search, ...o }; for (const k of Object.keys(v)) if (v[k]) p.set(k, v[k]); const s = p.toString(); return '/tools/admin' + (s ? '?' + s : ''); };
  const stat = (n, l) => `<div><b>${n}</b><span>${l}</span></div>`;
  const body = `${flash(msg)}<div class="bar"><h1>Admin</h1></div>${adminTabs('companies')}
<div class="card"><div class="statrow">${stat(ov.accounts, `accounts (${ov.newAccounts} new this week)`)}${stat(ov.live, 'pages live')}${stat(ov.draft, 'drafts')}${stat(ov.stopped, 'stopped')}</div>
<div class="statrow">${stat(ov.leads30, 'enquiries in 30 days')}${stat(ov.openReports, `<a href="/tools/admin/reports">open reports</a>`)}</div></div>
<form class="filters" method="get" action="/tools/admin"><input name="q" value="${esc(search)}" placeholder="Search company, address, owner, email or phone" aria-label="Search"><select name="status" aria-label="Status"><option value="">All</option>${['live', 'draft', 'stopped'].map(s => `<option value="${s}"${status === s ? ' selected' : ''}>${s}</option>`).join('')}</select><button class="btn secondary sm" type="submit">Search</button></form>
${data.rows.length ? `<div class="tw-scroll"><table class="lt"><thead><tr><th>Company</th><th>Owner</th><th>Status</th><th>Enquiries</th><th>Joined</th></tr></thead><tbody>
${data.rows.map(r => `<tr><td><a href="/tools/admin/companies/${r.id}"><strong>${esc(r.name)}</strong></a><br><small class="muted">/manufacturers/${esc(r.slug)}/</small>${r.open_reports ? ` <span class="badge stopped">${r.open_reports} report${r.open_reports > 1 ? 's' : ''}</span>` : ''}</td>
<td>${esc(r.owner)}<br><small class="muted">${esc(r.email)}${r.email_verified_at ? '' : ' (not confirmed)'}</small>${r.account_status === 'blocked' ? ' ' + badge('blocked') : ''}</td><td>${badge(r.status)}</td><td>${r.leads}</td><td class="nw">${esc(dt(r.created_at))}</td></tr>`).join('')}</tbody></table></div>
${data.pages > 1 ? `<p class="pager">${data.page > 1 ? `<a href="${qs({ page: data.page - 1 })}">← Newer</a>` : ''} Page ${data.page} of ${data.pages} (${data.total} companies) ${data.page < data.pages ? `<a href="${qs({ page: data.page + 1 })}">Older →</a>` : ''}</p>` : ''}`
  : '<div class="card center"><p class="muted">No company matches.</p></div>'}
<h2 class="sp">What the team did lately</h2>${audits.length ? `<ul class="log">${audits.map(a => `<li><span class="muted">${esc(dt(a.created_at))}</span> ${esc(a.actor || 'someone')}: <b>${esc(a.action.replace('admin_', '').replace(/_/g, ' '))}</b> ${esc(a.detail)}</li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}`;
  return layout({ title: 'Admin', body, user, csrf, mode: 'app', active: 'admin' });
}

export function adminCompany({ user, csrf, c, url, msg }) {
  const post = (action, label, cls, confirm, extra = '') => `<form method="post" action="/tools/admin/companies/${c.id}/${action}" class="inline"${confirm ? ` data-confirm="${esc(confirm)}"` : ''}>${csrfField(csrf)}${extra}<button type="submit" class="${cls}">${label}</button></form>`;
  const body = `${flash(msg)}<p><a href="/tools/admin">← All companies</a></p>
<div class="bar"><h1>${esc(c.name)}</h1>${badge(c.status)}${c.account_status === 'blocked' ? badge('blocked') : ''}</div>
<div class="card"><h2>Page</h2><p class="addr">${esc(url)}</p><p class="muted">Joined ${esc(dt(c.created_at))}. ${c.published_at ? `First live ${esc(dt(c.published_at))}.` : 'Never live.'} ${c.deployed_at ? `Last deployed ${esc(dt(c.deployed_at))}.` : ''} ${c.views} visits, ${c.leads} enquiries.</p>
${c.status === 'stopped' && c.stop_reason ? `<p class="flash err">Stopped: ${esc(c.stop_reason)}</p>` : ''}
${c.status === 'live' ? `<p><a class="btn secondary sm" href="${esc(url)}" target="_blank" rel="noopener">Open the live page ↗</a></p>` : ''}</div>
<div class="card"><h2>Owner</h2><p><strong>${esc(c.owner)}</strong><br>${esc(c.email)} ${c.email_verified_at ? '(confirmed)' : '(not confirmed)'}<br>${esc(c.phone)}<br>${esc([c.city, c.state].filter(Boolean).join(', '))} · ${esc(c.category)}</p>
<p class="actions">${c.account_status === 'blocked' ? post('unblock', 'Unblock this account', 'btn secondary sm') : (c.role === 'admin' || c.account_id === user.id ? '<span class="muted">Admins cannot be blocked here.</span>' : post('block', 'Block this account', 'btn secondary sm danger', 'Block this owner? They are logged out and their page goes offline.'))}</p></div>
<div class="card"><h2>${c.status === 'stopped' ? 'Turn the page on again' : 'Stop the page'}</h2>
${c.status === 'stopped' ? `<p class="muted">The owner will get an email. ${c.has_live ? 'The page will be live again at once.' : 'The page goes back to draft; the owner presses Put online.'}</p><p>${post('restore', 'Turn on again', 'btn')}</p>`
  : `<p class="muted">The page goes offline at once and the owner cannot put it online. The owner gets an email with your reason.</p><form method="post" action="/tools/admin/companies/${c.id}/stop" data-confirm="Stop this page now?">${csrfField(csrf)}<label>Reason (the owner will read this)<input name="reason" maxlength="300" required placeholder="For example: it copies another brand's name and logo"></label><button class="btn danger-btn" type="submit">Stop this page</button></form>`}</div>
${c.recentLeads.length ? `<div class="card"><h2>Latest enquiries <small class="muted">(${c.leads} in all)</small></h2><ul class="log">${c.recentLeads.map(l => `<li><span class="muted">${esc(dt(l.created_at))}</span> <b>${esc(l.name)}</b> ${esc(l.phone)}${l.product ? ` · ${esc(l.product)}` : ''} · ${esc(l.source)} <span class="badge">${esc(l.status)}</span></li>`).join('')}</ul></div>` : ''}
${c.reports.length ? `<div class="card"><h2>Reports about this page</h2><ul class="log">${c.reports.map(r => `<li><span class="muted">${esc(dt(r.created_at))}</span> <b>${esc(r.reason)}</b> ${r.status === 'closed' ? '(closed)' : ''}<br>${esc(r.details)}${r.reporter_email ? `<br><small class="muted">${esc(r.reporter_email)}</small>` : ''}</li>`).join('')}</ul></div>` : ''}
<div class="card"><h2>History</h2>${c.history.length ? `<ul class="log">${c.history.map(a => `<li><span class="muted">${esc(dt(a.created_at))}</span> ${esc(a.actor || '')}: <b>${esc(a.action.replace(/_/g, ' '))}</b> ${esc(a.detail)}</li>`).join('')}</ul>` : '<p class="muted">Nothing yet.</p>'}</div>`;
  return layout({ title: c.name, body, user, csrf, mode: 'app', active: 'admin' });
}

export function adminReports({ user, csrf, data, msg }) {
  const body = `${flash(msg)}<div class="bar"><h1>Reports</h1></div>${adminTabs('reports')}
<div class="ltabs"><a class="ltab${data.status === 'open' ? ' on' : ''}" href="/tools/admin/reports">Open</a><a class="ltab${data.status === 'closed' ? ' on' : ''}" href="/tools/admin/reports?status=closed">Closed</a></div>
${data.rows.length ? `<div class="tw-scroll"><table class="lt"><thead><tr><th>When</th><th>Page</th><th>What is wrong</th><th></th></tr></thead><tbody>${data.rows.map(r => `<tr><td class="nw">${esc(dt(r.created_at))}</td>
<td><a href="/tools/admin/companies/${r.company_id}"><strong>${esc(r.name)}</strong></a><br>${badge(r.company_status)}</td><td><b>${esc(r.reason)}</b><br>${esc(r.details).replace(/\n/g, '<br>')}${r.reporter_email ? `<br><small class="muted">${esc(r.reporter_email)}</small>` : ''}</td>
<td>${r.status === 'open' ? `<form method="post" action="/tools/admin/reports/${r.id}/close" class="inline">${csrfField(csrf)}<button class="btn secondary sm" type="submit">Mark as done</button></form>` : ''}</td></tr>`).join('')}</tbody></table></div>`
  : `<div class="card center"><p class="muted">No ${data.status} reports.</p></div>`}`;
  return layout({ title: 'Reports', body, user, csrf, mode: 'app', active: 'reports' });
}

export function adminLeads({ user, csrf, data, status, search }) {
  const qs = (o = {}) => { const p = new URLSearchParams(); const v = { status, q: search, ...o }; for (const k of Object.keys(v)) if (v[k]) p.set(k, v[k]); const s = p.toString(); return '/tools/admin/leads' + (s ? '?' + s : ''); };
  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  const tab = (key, label, n) => `<a class="ltab${status === key ? ' on' : ''}" href="${qs({ status: key, page: '' })}">${esc(label)} <span>${n}</span></a>`;
  const body = `<div class="bar"><h1>All enquiries</h1></div>${adminTabs('leads')}
<div class="ltabs">${tab('', 'All', total)}${tab('new', 'New', data.counts.new || 0)}${tab('contacted', 'Contacted', data.counts.contacted || 0)}${tab('won', 'Won', data.counts.won || 0)}</div>
<form class="filters" method="get" action="/tools/admin/leads"><input type="hidden" name="status" value="${esc(status)}"><input name="q" value="${esc(search)}" placeholder="Search buyer, phone, email, product or company" aria-label="Search enquiries"><button class="btn secondary sm" type="submit">Search</button></form>
${data.rows.length ? `<div class="tw-scroll"><table class="lt"><thead><tr><th>When</th><th>Company</th><th>Buyer</th><th>Wants</th><th>Source</th><th>Status</th></tr></thead><tbody>
${data.rows.map(r => `<tr><td class="nw">${esc(dt(r.created_at))}</td><td><a href="/tools/admin/companies/${r.company_id}"><strong>${esc(r.company)}</strong></a></td>
<td><strong>${esc(r.name)}</strong><br><a href="tel:${esc(r.phone)}">${esc(r.phone)}</a>${r.email ? `<br><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : ''}</td>
<td>${r.product ? `<b>${esc(r.product)}</b><br>` : ''}${esc(r.message).replace(/\n/g, '<br>')}</td><td>${esc(r.source)}</td><td><span class="badge">${esc(r.status)}</span></td></tr>`).join('')}</tbody></table></div>
${data.pages > 1 ? `<p class="pager">${data.page > 1 ? `<a href="${qs({ page: data.page - 1 })}">← Newer</a>` : ''} Page ${data.page} of ${data.pages} (${data.total} enquiries) ${data.page < data.pages ? `<a href="${qs({ page: data.page + 1 })}">Older →</a>` : ''}</p>` : ''}`
  : `<div class="card center"><p class="muted">${search || status ? 'No enquiry matches.' : 'No enquiries yet.'}</p></div>`}`;
  return layout({ title: 'All enquiries', body, user, csrf, mode: 'app', active: 'adminleads' });
}

// ---------------------------------------------------------------- help guide (/tools/help)
export function help({ user, csrf }) {
  const secs = user?.role === 'admin' ? [...GUIDE, TEAM_GUIDE] : GUIDE;
  const body = `<div class="doc">
<header class="doc-hero"><div class="eyebrow">Help guide</div><h1>How to make your company page</h1><p class="lead">Easy steps, in simple words. Follow them one by one. You will have a live page in about 20 minutes.</p>
<p class="actions">${user ? '<a class="btn" href="/tools/editor">Open the editor</a><a class="btn secondary" href="#deploy">How to put it online</a>' : '<a class="btn" href="/tools/signup">Make my page, it is free</a><a class="btn secondary" href="#start">Start reading</a>'}</p></header>
<div class="doc-body"><nav class="doc-toc" aria-label="On this page"><p class="doc-toc-t">On this page</p><ol>${secs.map((x, i) => `<li><a href="#${x.id}"><span>${i + 1}</span>${esc(x.title)}</a></li>`).join('')}</ol></nav>
<div class="doc-main">${secs.map((x, i) => `<section class="doc-sec" id="${x.id}"><h2><span class="doc-n">${i + 1}</span>${esc(x.title)}</h2><p class="doc-intro">${esc(x.intro)}</p>${x.html}<p class="doc-top"><a href="#top">↑ Back to the top</a></p></section>`).join('')}
<div class="doc-end card"><h2>Still stuck?</h2><p>Use <b>Report this page</b> at the bottom of any company page for a problem with a page, or write to the Maalbecho team through <a href="/#enquire">our enquiry form</a>. Tell us what you pressed and what you saw.</p></div></div></div></div>`;
  return layout({ title: 'Help guide', body: user ? body : `<div class="wrap doc-wrap">${body}</div>`, user, csrf, mode: user ? 'app' : 'site', active: 'help', robots: 'index,follow', path: '/tools/help',
    desc: 'A simple guide to making your company catalog page with Maalbecho: sign up, quick setup, the editor, putting it online, sharing and enquiries.' });
}
