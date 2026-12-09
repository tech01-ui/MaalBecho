// HTML templates for the generated pages. Pure functions: data in, HTML string out.

export const SITE = 'https://maalbecho.com';
const NAME = 'Maalbecho';
const GTM = 'GTM-WXWTQQGD';
let V = '1';
export const setAssetVersion = v => { V = v; };

export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const xml = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const json = o => JSON.stringify(o).replace(/</g, '\\u003c');
const fmtDate = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const trim = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…');
const abs = u => (/^https?:/i.test(u) ? u : SITE + (u.startsWith('/') ? u : '/' + u));

// ---------- Layout ----------
export function head({ title, description, path, image, type = 'website', jsonld = [], robots, extra = '' }) {
  const full = title.includes(NAME) ? title : `${title} | ${NAME}`;
  const canonical = SITE + path;
  const img = image || `${SITE}/assets/generated/og-default.png`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(trim(description, 160))}">
<link rel="canonical" href="${esc(canonical)}">${robots ? `\n<meta name="robots" content="${robots}">` : ''}
<meta property="og:site_name" content="${NAME}"><meta property="og:type" content="${type}"><meta property="og:title" content="${esc(full)}"><meta property="og:description" content="${esc(trim(description, 200))}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:image" content="${esc(img)}"><meta property="og:locale" content="en_IN">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(full)}"><meta name="twitter:description" content="${esc(trim(description, 200))}"><meta name="twitter:image" content="${esc(img)}">${extra}
<link rel="alternate" type="application/rss+xml" title="${NAME} blog" href="/blog/feed.xml">
<link rel="icon" type="image/svg+xml" href="/lp/favicon.svg"><link rel="apple-touch-icon" href="/lp/favicon-180.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,900&display=swap">
<link rel="stylesheet" href="/assets/css/site.css?v=${V}">
${jsonld.map(o => `<script type="application/ld+json">${json(o)}</script>`).join('\n')}
<script>window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});</script><script async src="https://www.googletagmanager.com/gtm.js?id=${GTM}"></script>
</head>`;
}

/** The site header, the same on every page: the static pages, the blog, the case studies and the Digital Catalog (catalog/shell.mjs).
 *  account: { href, label } replaces the Sign up button for someone who is logged in to the Digital Catalog. */
export const siteHeader = ({ active = '', account = null } = {}) => `<header class="mbhead"><div class="wrap nav"><a class="brand" href="/" aria-label="${NAME} home"><img class="brand-mark" src="/assets/brand/maalbecho-box.png" alt="" width="200" height="149"><div class="brand-text"><div class="logo">maalbecho<span>.</span></div><small>Factory se market tak</small></div></a><button class="menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="navlinks"><span></span><span></span><span></span></button><nav class="navlinks" id="navlinks" aria-label="Main navigation"><a href="/#who">Who we help</a><a href="/#approach">Why ${NAME}</a><a href="/case-studies/"${active === 'cases' ? ' aria-current="page"' : ''}>Case studies</a><a href="/blog/"${active === 'blog' ? ' aria-current="page"' : ''}>Blog</a><a href="/tools/digital-catalog/"${active === 'tools' ? ' aria-current="page"' : ''}>Free Digital Brochure</a>${account ? `<a class="btn secondary nav-signup" href="${esc(account.href)}">${esc(account.label)}</a>` : '<a class="btn secondary nav-signup" href="/tools/signup">Sign up</a>'}<a class="btn" href="/#enquire">Discuss my business ↗</a></nav></div></header>`;
const header = active => `<a class="skip" href="#main">Skip to content</a>
${siteHeader({ active })}`;

/** The site footer, the same on every page: the static pages, the blog, the case studies and the Digital Catalog (catalog/shell.mjs). */
export const siteFooter = () => `<footer class="mbfoot"><div class="wrap footergrid"><div><div class="logo" style="color:white">maalbecho<span>.</span></div><p>Your growth, our engine.</p><p>Sales growth for manufacturers, distributors &amp; wholesalers.</p></div><div><ul class="footerlinks"><li><a href="/case-studies/">Case studies</a></li><li><a href="/blog/">Blog</a></li><li><a href="/tools/digital-catalog/">Free Digital Brochure</a></li><li><a href="/tools/signup">Sign up</a></li><li><a href="/privacy.html">Privacy Policy</a></li></ul><p>© <span id="year">${new Date().getFullYear()}</span> ${NAME} · A <a href="https://www.teamvariance.com/">Team Variance</a> company</p></div></div></footer>`;
const footer = `${siteFooter()}
<div class="mobile-cta"><a class="btn" href="/#enquire">Discuss my business ↗</a></div>`;

export function page({ active, h, body, scripts = '', bodyClass = '' }) {
  return `${h}
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${header(active)}
<main id="main">${body}</main>
${footer}
<script src="/assets/js/site.js?v=${V}" defer></script>${scripts}
</body></html>
`;
}

const crumbs = items => `<ol class="crumbs" aria-label="Breadcrumb">${items.map((c, i) => `<li>${c.href && i < items.length - 1 ? `<a href="${c.href}">${esc(c.name)}</a>` : `<span aria-current="page">${esc(c.name)}</span>`}</li>`).join('')}</ol>`;
const crumbLd = items => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: abs(c.href || '/') })) });
const orgLd = { '@type': 'Organization', name: NAME, url: SITE, logo: `${SITE}/lp/favicon-180.png` };

// ---------- Blog ----------
function postCard(ps, tagPages) {
  const tags = ps.tags.slice(0, 2).map(t => `<li><span>${esc(t)}</span></li>`).join('');
  return `<article class="post-card"><div class="ph${ps.cardImg ? '' : ' empty'}">${ps.cardImg || '<span>maalbecho<b>.</b></span>'}</div><div class="body">${tags ? `<ul class="tags">${tags}</ul>` : ''}<h2><a href="${ps.url}">${esc(ps.title)}</a></h2><p>${esc(trim(ps.excerpt, 140))}</p><div class="meta"><span><time datetime="${ps.date}">${fmtDate(ps.date)}</time></span><span>${ps.body.minutes} min read</span></div></div></article>`;
}

export function blogIndex({ posts, page: n, pages, url, tagPages }) {
  const title = n === 1 ? 'Blog: growth ideas for manufacturers, distributors & wholesalers' : `Blog, page ${n}`;
  const desc = 'Practical guides on finding distributors, entering new markets and growing sales across India, from the Maalbecho team.';
  const crumbItems = [{ name: 'Home', href: '/' }, { name: 'Blog', href: '/blog/' }];
  const pager = pages > 1 ? `<nav class="pager" aria-label="Blog pages">${n > 1 ? `<a class="btn secondary" href="${n === 2 ? '/blog/' : `/blog/page/${n - 1}/`}" rel="prev">← Newer posts</a>` : '<span></span>'}${n < pages ? `<a class="btn secondary" href="/blog/page/${n + 1}/" rel="next">Older posts →</a>` : '<span></span>'}</nav>` : '';
  const body = `<section class="page-head"><div class="wrap">${crumbs(crumbItems)}<div class="eyebrow">The Maalbecho blog</div><h1>Ideas to grow your sales across India.</h1><p class="lead">${esc(desc)}</p></div></section>
<section><div class="wrap">${posts.length ? `<div class="posts">${posts.map(ps => postCard(ps, tagPages)).join('')}</div>${pager}` : '<div class="empty-state"><h2>Posts are on the way.</h2><p>We are writing our first guides. Check back soon.</p></div>'}</div></section>`;
  const h = head({ title, description: desc, path: url, robots: n > 1 ? 'noindex,follow' : undefined,
    jsonld: [{ '@context': 'https://schema.org', '@graph': [{ '@type': 'Blog', name: `${NAME} blog`, url: `${SITE}/blog/`, publisher: orgLd }] }, crumbLd(crumbItems)] });
  return page({ active: 'blog', h, body });
}

export function post({ ps, related, cover, heroImg = '', og, tagPages, robots }) {
  const hideCta = !!ps.hideCta;
  const crumbItems = [{ name: 'Home', href: '/' }, { name: 'Blog', href: '/blog/' }, { name: ps.title, href: ps.url }];
  const desc = ps.seoDescription || ps.excerpt;
  const url = SITE + ps.url;
  const toc = ps.body.toc.length >= 3 ? `<aside class="toc" aria-label="Table of contents"><strong>In this article</strong><ol>${ps.body.toc.map(t => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></aside>` : '';
  const ICO = {'wa': '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>', 'in': '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>', 'x': '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>', 'link': '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>', 'tag': '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z"/><path d="M7 7h.01"/></svg>'};
  const tags = ps.tags.length ? `<div class="tags-row"><span class="tags-ic" aria-hidden="true">${ICO.tag}</span><ul class="tags">${ps.tags.map(t => `<li>${tagPages.has(slugOf(t)) ? `<a href="/blog/tag/${slugOf(t)}/">${esc(t)}</a>` : `<span>${esc(t)}</span>`}</li>`).join('')}</ul></div>` : '';
  const share = `<div class="share"><span class="share-l">Share this article</span><div class="share-btns"><a class="sh sh-wa" href="https://wa.me/?text=${encodeURIComponent(ps.title + ' ' + url)}" target="_blank" rel="noopener" aria-label="Share on WhatsApp" title="WhatsApp">${ICO.wa}</a><a class="sh sh-in" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}" target="_blank" rel="noopener" aria-label="Share on LinkedIn" title="LinkedIn">${ICO.in}</a><a class="sh sh-x" href="https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(ps.title)}" target="_blank" rel="noopener" aria-label="Share on X" title="X">${ICO.x}</a><button type="button" class="sh sh-cp" data-copy="${esc(url)}" aria-label="Copy link" title="Copy link">${ICO.link}</button></div></div>`;
  const relatedHtml = related.length ? `<section class="cream more" aria-labelledby="more-title"><div class="wrap"><div class="more-head"><h2 id="more-title">More from the blog</h2><a class="text-link" href="/blog/">View all posts →</a></div><div class="posts">${related.map(r => postCard(r, tagPages)).join('')}</div></div></section>` : '';
  const ctaBox = hideCta ? '' : `<div class="cta-box"><div><h2>Want more distributors and new markets?</h2><p>Talk to us about where your next growth can come from.</p></div><a class="btn" href="/#enquire" data-cta="blog_post">Book a Free Consultation →</a></div>`;
  const body = `<section class="page-head${heroImg ? ' has-hero' : ''}">${heroImg ? `<div class="hero-bg" aria-hidden="true">${heroImg}</div>` : ''}<div class="wrap">${crumbs(crumbItems)}<h1>${esc(ps.title)}</h1>${ps.showLead === false ? '' : `<p class="lead">${esc(ps.excerpt)}</p>`}<div class="meta"><span>By ${esc(ps.author)}</span><span><time datetime="${ps.date}">${fmtDate(ps.date)}</time></span>${ps.updated && ps.updated !== ps.date ? `<span>Updated <time datetime="${ps.updated}">${fmtDate(ps.updated)}</time></span>` : ''}<span>${ps.body.minutes} min read</span></div></div></section>
<section style="padding-top:44px"><div class="wrap"><div class="article-wrap"><article>${cover ? `<div class="article-cover">${cover}</div>` : ''}<div class="prose">${ps.body.html}</div><div class="article-foot">${tags}${share}</div>
${ctaBox}</article>${toc}</div></div></section>${relatedHtml}`;
  const ld = [{ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: trim(ps.title, 110), description: desc, image: [og],
    datePublished: ps.date, dateModified: ps.updated || ps.lastmod || ps.date, author: { '@type': 'Organization', name: ps.author === 'Maalbecho Team' ? NAME : ps.author, url: SITE },
    publisher: { ...orgLd }, mainEntityOfPage: { '@type': 'WebPage', '@id': url }, keywords: ps.tags.join(', ') || undefined, inLanguage: 'en-IN' }, crumbLd(crumbItems)];
  const h = head({ title: ps.seoTitle || ps.title, description: desc, path: ps.url, image: og, type: 'article', jsonld: ld, robots,
    extra: `<meta property="article:published_time" content="${ps.date}"><meta property="article:modified_time" content="${ps.updated || ps.lastmod || ps.date}">` });
  return page({ active: 'blog', h, body });
}

const slugOf = s => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export function tagPage({ tag, tagPages }) {
  const url = `/blog/tag/${tag.slug}/`;
  const crumbItems = [{ name: 'Home', href: '/' }, { name: 'Blog', href: '/blog/' }, { name: tag.name, href: url }];
  const desc = `Maalbecho articles about ${tag.name.toLowerCase()}: practical guides for manufacturers, distributors and wholesalers in India.`;
  const body = `<section class="page-head"><div class="wrap">${crumbs(crumbItems)}<div class="eyebrow">Topic</div><h1>${esc(tag.name)}</h1><p class="lead">${esc(desc)}</p></div></section>
<section><div class="wrap"><div class="posts">${tag.posts.map(ps => postCard(ps, tagPages)).join('')}</div></div></section>`;
  const h = head({ title: `${tag.name}: articles and guides`, description: desc, path: url, jsonld: [crumbLd(crumbItems)] });
  return page({ active: 'blog', h, body });
}

export function feed(posts) {
  const items = posts.map(ps => `<item><title>${xml(ps.title)}</title><link>${SITE}${ps.url}</link><guid isPermaLink="true">${SITE}${ps.url}</guid><pubDate>${new Date(ps.date + 'T09:00:00Z').toUTCString()}</pubDate><description>${xml(ps.excerpt)}</description>${ps.tags.map(t => `<category>${xml(t)}</category>`).join('')}</item>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${NAME} blog</title><link>${SITE}/blog/</link><description>Practical growth guides for manufacturers, distributors and wholesalers in India.</description><language>en-in</language><atom:link href="${SITE}/blog/feed.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>
`;
}

// ---------- Error and message pages: one card, the same on the static site, the blog and the Digital Catalog ----------
const STATE_ICONS = {
  search: '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="21" cy="21" r="12"/><path d="M30 30l9 9"/><path d="M17 18h8M17 24h5"/></svg>',
  info: '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><circle cx="24" cy="24" r="17"/><path d="M24 22v11M24 15.5v.5"/></svg>',
  ok: '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="17"/><path d="M16.5 24.5l5 5 10-11"/></svg>',
  tools: '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M29 9a8 8 0 00-9.5 10.6L9 30.1a3.5 3.5 0 105 5l10.5-10.5A8 8 0 0035 15l-5 5-4.5-1.5L24 14l5-5z"/></svg>',
  lock: '<svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="12" y="21" width="24" height="17" rx="3"/><path d="M17 21v-5a7 7 0 0114 0v5"/></svg>',
};
/** The card in the middle of an error or message page. actions: [[href, label, primary?], ...] */
export const stateCard = ({ code = '', icon = 'info', title, text, actions = [] }) => `<div class="state-wrap"><div class="state-card">${code ? `<p class="state-code">${esc(code)}</p>` : ''}<div class="state-icon ${esc(icon)}">${STATE_ICONS[icon] || STATE_ICONS.info}</div>
<h1>${esc(title)}</h1><p class="state-text">${esc(text)}</p>
${actions.length ? `<div class="state-actions">${actions.map(([href, label, primary]) => `<a class="btn${primary ? '' : ' secondary'}" href="${esc(href)}">${esc(label)}</a>`).join('')}</div>` : ''}</div></div>`;

/** Ready-made error pages for the static site and the blog (same words as the Digital Catalog's). */
export const ERRORS = {
  404: { code: '404', icon: 'search', title: 'Page not found', text: 'We could not find this page. The link may be old or typed wrong.', actions: [['/blog/', 'Read our blog', false], ['/', 'Go to the home page', true]] },
  403: { code: '403', icon: 'lock', title: 'You cannot open this page', text: 'This page is private. If you think you should see it, log in or ask the Maalbecho team.', actions: [['/', 'Go to the home page', true]] },
  500: { code: '500', icon: 'tools', title: 'Something went wrong', text: 'Sorry, this page could not load right now. Please try again in a minute.', actions: [['/', 'Go to the home page', true]] },
  503: { code: '503', icon: 'tools', title: 'We will be back soon', text: 'Maalbecho is being updated. Please try again in a few minutes.', actions: [['/', 'Go to the home page', true]] },
};
export function errorPage(status = 404) {
  const e = ERRORS[status] || ERRORS[500];
  const h = head({ title: e.title, description: e.text, path: `/${status}`, robots: 'noindex' });
  return page({ active: '', h, body: stateCard(e), bodyClass: 'state-body' });
}

export function notFound() {
  return errorPage(404);
}
// ---------- Case studies ----------
function caseCard(cs) {
  return `<article class="card case-card"><div class="ph">${cs.cardImg}</div><div class="body"><ul class="tags">${cs.services.slice(0, 3).map(x => `<li><span>${esc(x)}</span></li>`).join('')}</ul><h2><a href="${cs.url}" data-case="${cs.slug}">${esc(cs.title)}</a></h2><h4>${esc(cs.industry)}</h4><p>${esc(trim(cs.summary, 150))}</p><span class="text-link" aria-hidden="true">Read case study →</span></div></article>`;
}

export function caseIndex({ cases }) {
  const crumbItems = [{ name: 'Home', href: '/' }, { name: 'Case studies', href: '/case-studies/' }];
  const desc = 'See how Maalbecho and Team Variance helped manufacturers and wholesalers grow with new websites, creatives, marketing and apps.';
  const body = `<section class="page-head"><div class="wrap">${crumbs(crumbItems)}<div class="eyebrow">Case studies</div><h1>Real businesses. Measurable growth.</h1><p class="lead">${esc(desc)}</p></div></section>
<section><div class="wrap"><div class="posts">${cases.map(caseCard).join('')}</div></div></section>`;
  const h = head({ title: 'Case studies: real businesses, measurable growth', description: desc, path: '/case-studies/',
    jsonld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Maalbecho case studies', url: `${SITE}/case-studies/`,
      mainEntity: { '@type': 'ItemList', itemListElement: cases.map((c, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + c.url, name: c.title })) } }, crumbLd(crumbItems)] });
  return page({ active: 'cases', h, body });
}

export function casePage({ cs, cover, others, og }) {
  const crumbItems = [{ name: 'Home', href: '/' }, { name: 'Case studies', href: '/case-studies/' }, { name: cs.title, href: cs.url }];
  const desc = cs.seoDescription || cs.summary;
  const stats = cs.stats.length ? `<ul class="cs-stats">${cs.stats.map(s => `<li><b>${esc(s.value)}</b><span>${esc(s.label)}</span></li>`).join('')}</ul>` : '';
  const btn = (cls = '') => `<button type="button" class="btn ${cls}" data-open-case>Read full case study ↓</button>`;
  const more = others.length ? `<section class="cream"><div class="wrap"><h2>More case studies</h2><div class="posts">${others.slice(0, 3).map(caseCard).join('')}</div></div></section>` : '';
  const body = `<section class="cs-hero"><div class="wrap">${crumbs(crumbItems)}<div class="cs-cover">${cover}</div></div></section>
<section style="padding-top:44px"><div class="wrap cs-layout"><article>
<div class="eyebrow">Case study · ${esc(cs.industry)}</div><h1 style="font-size:clamp(32px,4vw,48px)">${esc(cs.headline)}</h1><p class="lead">${esc(cs.summary)}</p>
${cs.services.length ? `<ul class="tags">${cs.services.map(s => `<li><span>${esc(s)}</span></li>`).join('')}</ul>` : ''}
<p>${btn()}</p>
${stats}<div class="prose">${cs.body.html}</div>
<div class="cta-box"><div><h2>Want results like these?</h2><p>Tell us about your business and we will explore your next stage of growth.</p></div><a class="btn" href="/#enquire" data-cta="case_study_page">Book a Free Consultation →</a></div>
</article>
<aside class="cs-aside"><h2>Get the full case study</h2><p>The complete ${cs.pdf ? 'PDF' : 'story'} with screens, process and results. Share a few details and the download starts instantly.</p>${btn()}<ul><li>Free, no spam</li><li>Takes 20 seconds</li><li>Instant PDF download</li></ul></aside></div></section>${more}
<div class="cs-mobile-bar">${btn()}</div>
${modal(cs)}`;
  const ld = [{ '@context': 'https://schema.org', '@type': 'Article', headline: cs.seoTitle || `${cs.title} case study`, description: desc, image: [og],
    author: { '@type': 'Organization', name: NAME, url: SITE }, publisher: { ...orgLd }, mainEntityOfPage: `${SITE}${cs.url}`, about: cs.industry, inLanguage: 'en-IN',
    dateModified: cs.lastmod, datePublished: cs.lastmod }, crumbLd(crumbItems)];
  const h = head({ title: cs.seoTitle || `${cs.title} case study`, description: desc, path: cs.url, image: og, type: 'article', jsonld: ld });
  return page({ active: 'cases', h, body, bodyClass: 'has-cs-bar', scripts: `\n<script src="/assets/js/case-study.js?v=${V}" defer></script>` });
}

function modal(cs) {
  return `<dialog class="cs-modal" id="csModal" aria-labelledby="csModalTitle" data-slug="${esc(cs.slug)}" data-title="${esc(cs.title)}" data-pdf="${esc(cs.pdf)}">
<div class="mh"><small>Free download</small><h2 id="csModalTitle">Get the ${esc(cs.title)} case study</h2><button class="x" type="button" data-close aria-label="Close">×</button></div>
<form id="csForm" novalidate>
<div><label for="cs-name">Your name *</label><input id="cs-name" name="name" autocomplete="name" maxlength="80" required><span class="field-err" data-err="name" hidden></span></div>
<div><label for="cs-phone">Mobile number *</label><div class="phone"><span>+91</span><input id="cs-phone" name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="14" placeholder="98765 43210" required></div><span class="field-err" data-err="phone" hidden></span></div>
<div><label for="cs-reason">Why are you reading this? *</label><select id="cs-reason" name="reason" required><option value="">Select a reason</option><option>Evaluating Maalbecho for my business</option><option>Comparing growth partners</option><option>Research / learning</option><option>Other</option></select><span class="field-err" data-err="reason" hidden></span></div>
<input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">
<p class="msg" id="csMsg" role="alert" hidden></p>
<button class="btn" type="submit" id="csSubmit">Download case study ↓</button>
<p class="fine">By continuing you agree to be contacted about your enquiry. See our <a href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>
</form>
<div class="done" id="csDone" hidden><div class="tick" aria-hidden="true">✓</div><h2>Your download has started</h2><p>If it didn't start, <a id="csFallback" href="${esc(cs.pdf)}" target="_blank" rel="noopener" download>download the PDF here</a>.</p><button class="btn secondary" type="button" data-close>Close</button></div>
</dialog>`;
}

// ---------- Sitemap / robots ----------
export function sitemap(urls) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `<url><loc>${xml(SITE + u.loc)}</loc><lastmod>${u.lastmod}</lastmod><priority>${u.priority}</priority></url>`).join('\n')}
</urlset>
`;
}
export function robots() {
  return `User-agent: *
Allow: /
Disallow: /assets/case-studies/*.pdf$
Disallow: /admin/
Disallow: /tools/catalog/app/
Disallow: /tools/catalog/admin/

Sitemap: ${SITE}/sitemap.xml
Sitemap: ${SITE}/company/sitemap.xml
`;
}
