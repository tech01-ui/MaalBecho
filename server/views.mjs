// Admin panel HTML (server-rendered, no template engine). No inline scripts: admin.js reads data-attributes.
import { esc } from '../build/templates.mjs';
import { TEMPLATES } from '../build/lib/htmlblock-templates.mjs';
import { unwrapFull } from '../build/lib/htmlblock.mjs';
import { SECTION_TYPES } from '../build/lib/sections.mjs';

const jsonScript = (id, v) => `<script type="application/json" id="${id}">${JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')}</script>`;

const fmt = d => (d ? new Date(d.replace(' ', 'T') + (d.length > 10 ? 'Z' : '')).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
const csrfField = t => `<input type="hidden" name="_csrf" value="${esc(t)}">`;

function layout({ title, body, user, csrf, active = '' }) {
  const nav = user ? `<nav class="an" aria-label="Admin">
    <a href="/admin/"${active === 'posts' ? ' aria-current="page"' : ''}>Posts</a>
    <a href="/admin/posts/new"${active === 'new' ? ' aria-current="page"' : ''}>New post</a>
    ${user.role === 'admin' ? `<a href="/admin/users"${active === 'users' ? ' aria-current="page"' : ''}>Users</a>` : ''}
    <a href="/admin/account"${active === 'account' ? ' aria-current="page"' : ''}>Account</a>
    <a href="/blog/" target="_blank" rel="noopener">View blog ↗</a>
    <form method="post" action="/admin/logout" class="inline">${csrfField(csrf)}<button type="submit" class="linklike">Log out (${esc(user.name)})</button></form>
  </nav>` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>${esc(title)} | Maalbecho admin</title>
<link rel="icon" type="image/svg+xml" href="/lp/favicon.svg">
<link rel="stylesheet" href="/admin/assets/admin.css"></head><body>
<header class="ah"><a class="logo" href="/admin/">maalbecho<span>.</span> <small>blog admin</small></a>${nav}</header>
<main class="am">${body}</main></body></html>`;
}
const flash = (f) => (f ? `<div class="flash ${f.type || 'ok'}" role="status">${esc(f.text)}</div>` : '');
const errList = e => (e && e.length ? `<div class="flash err" role="alert"><strong>Please fix:</strong><ul>${e.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');

export function login({ error, token }) {
  return layout({ title: 'Log in', body: `<div class="card login"><h1>Log in</h1>
${error ? `<div class="flash err" role="alert">${esc(error)}</div>` : ''}
<form method="post" action="/admin/login"><input type="hidden" name="_lt" value="${esc(token)}">
<label>Email<input name="email" type="email" autocomplete="username" required autofocus></label>
<label>Password<input name="password" type="password" autocomplete="current-password" required></label>
<button class="btn" type="submit">Log in</button></form></div>` });
}

export function postsList({ rows, q, status, user, csrf, msg }) {
  const body = `${flash(msg)}<div class="bar"><h1>Posts</h1><a class="btn" href="/admin/posts/new">+ New post</a></div>
<form class="filters" method="get" action="/admin/"><input name="q" value="${esc(q)}" placeholder="Search title or URL" aria-label="Search">
<select name="status" aria-label="Status"><option value="">All</option><option value="published"${status === 'published' ? ' selected' : ''}>Published</option><option value="draft"${status === 'draft' ? ' selected' : ''}>Drafts</option></select>
<button class="btn ghost" type="submit">Filter</button></form>
${rows.length ? `<div class="tw"><table><thead><tr><th>Title</th><th>Status</th><th>Publish date</th><th>Author</th><th>Updated</th><th></th></tr></thead><tbody>
${rows.map(r => `<tr><td><a href="/admin/posts/${r.id}/edit"><strong>${esc(r.title)}</strong></a><br><small>/blog/${esc(r.slug)}/</small></td>
<td><span class="badge ${r.status}">${r.status === 'published' ? 'Published' : 'Draft'}</span></td><td>${esc(fmt(r.published_at))}</td><td>${esc(r.author_name)}</td><td>${esc(fmt(r.updated_at))}</td>
<td class="act"><a href="/admin/posts/${r.id}/edit">Edit</a>${r.status === 'published' ? ` <a href="/blog/${esc(r.slug)}/" target="_blank" rel="noopener">View</a>` : ` <a href="/admin/preview/${r.id}" target="_blank" rel="noopener">Preview</a>`}
<form method="post" action="/admin/posts/${r.id}/delete" class="inline" data-confirm="Delete “${esc(r.title)}”? This cannot be undone.">${csrfField(csrf)}<button type="submit" class="linklike danger">Delete</button></form></td></tr>`).join('')}
</tbody></table></div>` : `<div class="card empty"><p>No posts found.</p><a class="btn" href="/admin/posts/new">Write your first post</a></div>`}`;
  return layout({ title: 'Posts', body, user, csrf, active: 'posts' });
}

// Side-by-side "HTML block" dialog: code on the left, sandboxed preview on the right. Behaviour is in admin.js.
const htmlBlockDialog = csrf => `
<dialog id="hbDialog" class="hb" aria-labelledby="hbTitle">
 <div class="hb-head"><h2 id="hbTitle">HTML block</h2><button type="button" class="linklike" id="hbClose">Close</button></div>
 <div class="hb-body">
  <div class="hb-left">
   <div class="hb-tools"><label>Start from a template<select id="hbTpl"><option value="">Choose…</option>${TEMPLATES.map(t => `<option value="${t.id}" data-html="${esc(t.html)}">${esc(t.label)}</option>`).join('')}</select></label>
    <button type="button" class="btn ghost sm" id="hbImg">Upload image</button><input type="file" id="hbImgFile" accept="image/jpeg,image/png,image/webp,image/gif" hidden></div>
   <textarea id="hbCode" spellcheck="false" autocomplete="off" aria-label="HTML code" placeholder="Paste or write HTML with inline styles, for example:&#10;&lt;div style=&quot;background-color:#faf7f2;padding:20px;border-radius:12px&quot;&gt;&#10;  &lt;h3&gt;Heading&lt;/h3&gt;&#10;  &lt;p&gt;Text&lt;/p&gt;&#10;&lt;/div&gt;"></textarea>
   <div class="hb-meta"><span id="hbSize">0 / 20 KB</span><span>Inline <code>style="…"</code> only. No scripts. <a href="/admin/guide" target="_blank" rel="noopener">Rules ↗</a></span></div>
  </div>
  <div class="hb-right">
   <div class="hb-bar"><button type="button" class="btn" id="hbPreview">Preview</button>
    <span class="hb-seg" role="group" aria-label="Preview width"><button type="button" data-w="desktop" aria-pressed="true">Desktop</button><button type="button" data-w="mobile" aria-pressed="false">Mobile</button></span>
    <small class="muted">Ctrl+Enter</small></div>
   <div class="hb-framewrap" id="hbFrameWrap"><iframe id="hbFrame" name="hbFrame" sandbox="" title="Preview of the HTML block"></iframe><p class="hb-empty" id="hbEmpty">Click <b>Preview</b> to see how it will look on the blog.</p></div>
   <div id="hbNotes" class="hb-notes" role="status" aria-live="polite"></div>
  </div>
 </div>
 <div class="hb-foot"><button type="button" class="btn ghost" id="hbCancel">Cancel</button><button type="button" class="btn" id="hbInsert" disabled>Insert into post</button></div>
 <form id="hbForm" method="post" action="/admin/html-frame" target="hbFrame" hidden>${csrfField(csrf)}<input type="hidden" name="html" id="hbHtml"></form>
</dialog>`;

export function editor({ post, errors, user, csrf, isNew, msg }) {
  const p = post;
  const sec = !!p.body_json && p.body_mode === 'html';
  const mode = sec ? 'sections' : p.body_mode === 'html' ? 'html' : 'visual';
  const body = `${flash(msg)}${errList(errors)}
<form id="postForm" method="post" action="${isNew ? '/admin/posts' : `/admin/posts/${p.id}`}" class="editor" data-csrf="${esc(csrf)}" novalidate>${csrfField(csrf)}
<div class="bar"><h1>${isNew ? 'New post' : 'Edit post'}</h1>
 <div class="btns"><button class="btn ghost" type="button" id="liveBtn" title="See the whole page as visitors will see it, with your unsaved changes">Live preview</button><button class="btn ghost" type="submit" name="action" value="draft">Save draft</button>
 <button class="btn" type="submit" name="action" value="publish">${p.status === 'published' ? 'Update post' : 'Publish'}</button>
 ${isNew ? '' : `<a class="btn ghost" href="/admin/preview/${p.id}" target="_blank" rel="noopener">Preview</a>`}</div></div>
<div class="grid">
 <div class="main">
  <label>Title<input id="title" name="title" value="${esc(p.title)}" maxlength="120" required placeholder="e.g. How to find new distributors in India"></label>
  <label>URL ending<input id="slug" name="slug" value="${esc(p.slug)}" maxlength="80" placeholder="auto from title"><small id="slugHint">maalbecho.com/blog/<b>${esc(p.slug || 'your-title')}</b>/</small></label>
  <label>Short summary <small id="exCount" class="count"></small><textarea id="excerpt" name="excerpt" rows="3" maxlength="200" placeholder="1–2 sentences shown on the blog list and in Google results (about 150 characters).">${esc(p.excerpt)}</textarea></label>
  <label class="chk"><input type="hidden" name="show_lead" value="0"><input type="checkbox" name="show_lead" value="1"${p.show_lead === 0 ? '' : ' checked'}> Show this summary under the title on the post page <small class="muted">Untick to hide it there. It is still used on the blog list and in Google.</small></label>
  <div class="field"><span class="lbl">Article <a class="hint" href="/admin/guide" target="_blank" rel="noopener">Writing guide for AI ↗</a></span><div class="modebar" role="group" aria-label="Editing mode"><button type="button" id="modeSections" aria-pressed="${mode === 'sections'}">Page builder</button><button type="button" id="modeVisual" aria-pressed="${mode === 'visual'}">Visual editor</button><button type="button" id="modeHtml" aria-pressed="${mode === 'html'}">HTML code</button><small class="muted"><b>Page builder</b>: add sections like banners and FAQs with buttons. No code needed.</small></div>
   <div id="builderWrap" class="bld"${mode === 'sections' ? '' : ' hidden'}><div class="bld-pal" id="bldPal" aria-label="Sections you can add"></div><div class="bld-main"><div id="bldList" class="bld-list" aria-live="polite"></div><p id="bldNote" class="hb-notes warn" role="status"></p></div></div>
   <div id="visualWrap"${mode === 'visual' ? '' : ' hidden'}><div id="editor" aria-label="Article body"></div></div>
   <div id="htmlWrap" class="hf"${mode === 'html' ? '' : ' hidden'}>
    <div class="hf-left"><textarea id="fullCode" spellcheck="false" autocomplete="off" aria-label="Article HTML code" placeholder="Paste or write the whole article as HTML. Use inline style=&quot;…&quot; for any CSS (tables, boxes, colours). Headings h2/h3 build the table of contents."></textarea>
     <div class="hb-meta"><span id="fullSize">0 / 100 KB</span><span>Inline <code>style="…"</code> only. No scripts. <a href="/admin/guide" target="_blank" rel="noopener">Rules ↗</a></span></div></div>
    <div class="hf-right"><div class="hb-bar"><button type="button" class="btn" id="fullPreview">Preview</button>
      <span class="hb-seg" id="fullSeg" role="group" aria-label="Preview width"><button type="button" data-w="desktop" aria-pressed="true">Desktop</button><button type="button" data-w="mobile" aria-pressed="false">Mobile</button></span><small class="muted">Ctrl+Enter</small></div>
     <div class="hb-framewrap" id="fullFrameWrap"><iframe id="fullFrame" name="fullFrame" sandbox="" title="Preview of the article"></iframe><p class="hb-empty" id="fullEmpty">Click <b>Preview</b> to see how the article will look on the blog.</p></div>
     <div id="fullNotes" class="hb-notes" role="status" aria-live="polite"></div></div>
   </div>
   <textarea id="initialBody" hidden>${esc(mode === 'sections' ? '' : p.body_mode === 'html' ? unwrapFull(p.body_html) : p.body_html)}</textarea><input type="hidden" id="bodyHtml" name="body_html"><input type="hidden" id="bodyJson" name="body_json"><input type="hidden" id="bodyMode" name="body_mode" value="${mode}">${jsonScript('sectionSchema', SECTION_TYPES)}${jsonScript('sectionsInit', sec ? (() => { try { return JSON.parse(p.body_json); } catch { return []; } })() : [])}</div>
 </div>
 <aside class="side">
  <div class="card"><h2>Publishing</h2>
   <label>Publish date<input type="date" name="published_at" value="${esc((p.published_at || '').slice(0, 10))}" required></label>
   <label>Standard banner at the end<select name="cta_mode"><option value="auto"${p.cta_mode === 'show' || p.cta_mode === 'hide' ? '' : ' selected'}>Automatic: hide it if this post has its own banner</option><option value="show"${p.cta_mode === 'show' ? ' selected' : ''}>Always show</option><option value="hide"${p.cta_mode === 'hide' ? ' selected' : ''}>Hide</option></select><small class="muted">The "Book a Free Consultation" box under every post.</small></label>
   <p class="muted">Status: <span class="badge ${p.status}">${p.status === 'published' ? 'Published' : 'Draft'}</span><br>A future date schedules the post.</p></div>
  <div class="card"><h2>Cover image</h2>
   <input type="hidden" id="coverPath" name="cover_path" value="${esc(p.cover_path)}">
   <div id="coverBox" class="cover"${p.cover_path ? '' : ' hidden'}><img id="coverImg" alt="" src="${esc(p.cover_path)}"><button type="button" id="coverRemove" class="linklike danger">Remove</button></div>
   <input type="file" id="coverFile" accept="image/jpeg,image/png,image/webp,image/gif">
   <small class="muted">Landscape works best (16:9, e.g. 1600×900). JPG, PNG, WebP or GIF, up to 10 MB.</small>
   <label>Image description<input name="cover_alt" value="${esc(p.cover_alt)}" maxlength="140" placeholder="Describe the image in a few words"></label></div>
  <div class="card"><h2>Hero picture</h2>
   <input type="hidden" id="heroPath" name="hero_path" value="${esc(p.hero_path || '')}">
   <div id="heroBox" class="cover"${p.hero_path ? '' : ' hidden'}><img id="heroImg" alt="" src="${esc(p.hero_path || '')}"><button type="button" id="heroRemove" class="linklike danger">Remove</button></div>
   <input type="file" id="heroFile" accept="image/jpeg,image/png,image/webp,image/gif">
   <small class="muted">Optional. A wide picture shown <b>behind the title</b> at the top of the post, with a dark layer so the white title stays easy to read. Leave empty for the plain light header.</small></div>
  <div class="card"><h2>Topics</h2><label class="sr">Topics<input name="tags" value="${esc((p.tags || []).join(', '))}" placeholder="Distribution, Growth"></label><small class="muted">1–3 topics, separated by commas.</small></div>
  <details class="card"><summary><h2>SEO (optional)</h2></summary>
   <label>SEO title <small id="stCount" class="count"></small><input id="seoTitle" name="seo_title" value="${esc(p.seo_title)}" maxlength="70" placeholder="Leave blank to use the title"></label>
   <label>SEO description <small id="sdCount" class="count"></small><textarea id="seoDesc" name="seo_description" rows="3" maxlength="200" placeholder="Leave blank to use the short summary">${esc(p.seo_description)}</textarea></label>
   <div class="serp" id="serp" aria-hidden="true"><div class="u">maalbecho.com › blog › <span id="serpSlug"></span></div><div class="t" id="serpTitle"></div><div class="d" id="serpDesc"></div></div></details>
 </aside>
</div></form>${htmlBlockDialog(csrf)}
<form id="fullForm" method="post" action="/admin/html-frame" target="fullFrame" hidden>${csrfField(csrf)}<input type="hidden" name="mode" value="full"><input type="hidden" name="html" id="fullHtml"></form>
<dialog id="liveDialog" class="live" aria-label="Live preview"><div class="live-bar"><b>Live preview</b><span class="hb-seg" id="liveSeg" role="group" aria-label="Preview width"><button type="button" data-w="desktop" aria-pressed="true">Desktop</button><button type="button" data-w="mobile" aria-pressed="false">Mobile</button></span><button type="button" class="btn ghost" id="liveRefresh">Refresh</button><span class="muted">This is your unsaved article on the real blog page.</span><button type="button" class="btn" id="liveClose">Close</button></div><div class="live-wrap" id="liveWrap"><iframe id="liveFrame" name="liveFrame" sandbox="allow-popups allow-popups-to-escape-sandbox" title="Live preview of the post"></iframe></div></dialog>
<form id="liveForm" method="post" action="/admin/live-preview" target="liveFrame" hidden>${csrfField(csrf)}</form>
<script src="/admin/assets/quill/quill.js"></script><script src="/admin/assets/admin.js"></script><script src="/admin/assets/builder.js"></script>`;
  return layout({ title: isNew ? 'New post' : 'Edit post', body, user, csrf, active: isNew ? 'new' : 'posts' }).replace('<link rel="stylesheet" href="/admin/assets/admin.css">', '<link rel="stylesheet" href="/admin/assets/quill/quill.snow.css"><link rel="stylesheet" href="/admin/assets/admin.css">');
}

export function usersPage({ list, user, csrf, msg }) {
  const body = `${flash(msg)}<div class="bar"><h1>Users</h1></div>
<div class="tw"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>
${list.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${u.role}</td><td><span class="badge ${u.active ? 'published' : 'draft'}">${u.active ? 'Active' : 'Disabled'}</span></td>
<td class="act"><form method="post" action="/admin/users/${u.id}/reset" class="inline" data-confirm="Create a new temporary password for ${esc(u.name)}?">${csrfField(csrf)}<button class="linklike" type="submit">Reset password</button></form>
${u.id === user.id ? '' : `<form method="post" action="/admin/users/${u.id}/toggle" class="inline">${csrfField(csrf)}<button class="linklike ${u.active ? 'danger' : ''}" type="submit">${u.active ? 'Disable' : 'Enable'}</button></form>`}</td></tr>`).join('')}
</tbody></table></div>
<div class="card" style="max-width:520px"><h2>Add a user</h2><form method="post" action="/admin/users">${csrfField(csrf)}
<label>Name<input name="name" required maxlength="80"></label><label>Email<input type="email" name="email" required></label>
<label>Role<select name="role"><option value="writer">Writer (posts only)</option><option value="admin">Admin (also users and backup)</option></select></label>
<button class="btn" type="submit">Create user</button><p class="muted">A temporary password is shown once. Ask them to change it under Account.</p></form></div>
<div class="card" style="max-width:520px"><h2>Backup</h2><p class="muted">Download a copy of the blog database. Images are in the <code>data/uploads</code> folder on the server.</p><a class="btn ghost" href="/admin/backup">Download database backup</a></div>`;
  return layout({ title: 'Users', body, user, csrf, active: 'users' });
}

export function accountPage({ user, csrf, msg, errors }) {
  const body = `${flash(msg)}${errList(errors)}<div class="bar"><h1>Account</h1></div>
<div class="card" style="max-width:520px"><p><strong>${esc(user.name)}</strong><br>${esc(user.email)} · ${user.role}</p>
<h2>Change password</h2><form method="post" action="/admin/account/password">${csrfField(csrf)}
<label>Current password<input type="password" name="current" autocomplete="current-password" required></label>
<label>New password (10+ characters)<input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
<button class="btn" type="submit">Change password</button></form></div>`;
  return layout({ title: 'Account', body, user, csrf, active: 'account' });
}

export function guidePage({ html, user, csrf }) {
  const body = `<div class="bar"><h1>Writing guide for AI</h1><div class="btns"><button type="button" class="btn" id="guideCopy">Copy instructions</button><a class="btn ghost" href="/admin/guide.md" download="maalbecho-blog-ai-guide.md">Download .md</a></div></div>
<p class="muted">Paste these instructions into any AI together with your article content. The AI then returns text and HTML blocks that are safe to paste here.</p>
<div class="card guide">${html}</div><script src="/admin/assets/admin.js"></script>`;
  return layout({ title: 'Writing guide for AI', body, user, csrf });
}

export const message = (title, text) => layout({ title, body: `<div class="card login"><h1>${esc(title)}</h1><p>${esc(text)}</p><a class="btn" href="/admin/">Back to posts</a></div>` });
