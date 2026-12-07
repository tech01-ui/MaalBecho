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
function head({ title, description, path, image, type = 'website', jsonld = [], robots, extra = '' }) {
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

const header = active => `<a class="skip" href="#main">Skip to content</a>
<header><div class="wrap nav"><a class="brand" href="/" aria-label="${NAME} home"><img class="brand-mark" src="/assets/brand/maalbecho-box.png" alt="" width="200" height="149"><div class="brand-text"><div class="logo">maalbecho<span>.</span></div><small>Factory se market tak</small></div></a><button class="menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="navlinks"><span></span><span></span><span></span></button><nav class="navlinks" id="navlinks" aria-label="Main navigation"><a href="/#who">Who we help</a><a href="/#approach">Why ${NAME}</a><a href="/case-studies/"${active === 'cases' ? ' aria-current="page"' : ''}>Case studies</a><a href="/blog/"${active === 'blog' ? ' aria-current="page"' : ''}>Blog</a><a class="btn" href="/#enquire">Discuss my business ↗</a></nav></div></header>`;

const footer = `<footer><div class="wrap footergrid"><div><div class="logo" style="color:white">maalbecho<span>.</span></div><p>Your growth, our engine.</p><p>Sales growth for manufacturers, distributors &amp; wholesalers.</p></div><div><ul class="footerlinks"><li><a href="/case-studies/">Case studies</a></li><li><a href="/blog/">Blog</a></li><li><a href="/privacy.html">Privacy Policy</a></li></ul><p>© <span id="year">${new Date().getFullYear()}</span> ${NAME} · A <a href="https://www.teamvariance.com/">Team Variance</a> company</p></div></div></footer>
<div class="mobile-cta"><a class="btn" href="/#enquire">Discuss my business ↗</a></div>`;

function page({ active, h, body, scripts = '', bodyClass = '' }) {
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

export function post({ ps, related, cover, og, tagPages, robots }) {
  const hideCta = !!ps.hideCta;
  const crumbItems = [{ name: 'Home', href: '/' }, { name: 'Blog', href: '/blog/' }, { name: ps.title, href: ps.url }];
  const desc = ps.seoDescription || ps.excerpt;
  const url = SITE + ps.url;
  const toc = ps.body.toc.length >= 3 ? `<aside class="toc" aria-label="Table of contents"><strong>In this article</strong><ol>${ps.body.toc.map(t => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join('')}</ol></aside>` : '';
  const tags = ps.tags.length ? `<ul class="tags">${ps.tags.map(t => `<li>${tagPages.has(slugOf(t)) ? `<a href="/blog/tag/${slugOf(t)}/">${esc(t)}</a>` : `<span>${esc(t)}</span>`}</li>`).join('')}</ul>` : '';
  const share = `<div class="share"><span>Share:</span><a href="https://wa.me/?text=${encodeURIComponent(ps.title + ' ' + url)}" target="_blank" rel="noopener">WhatsApp</a><a href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}" target="_blank" rel="noopener">LinkedIn</a><a href="https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(ps.title)}" target="_blank" rel="noopener">X</a><button type="button" data-copy="${esc(url)}">Copy link</button></div>`;
  const relatedHtml = related.length ? `<section class="cream more" aria-labelledby="more-title"><div class="wrap"><div class="more-head"><h2 id="more-title">More from the blog</h2><a class="text-link" href="/blog/">View all posts →</a></div><div class="posts">${related.map(r => postCard(r, tagPages)).join('')}</div></div></section>` : '';
  const ctaBox = hideCta ? '' : `<div class="cta-box"><div><h2>Want more distributors and new markets?</h2><p>Talk to us about where your next growth can come from.</p></div><a class="btn" href="/#enquire" data-cta="blog_post">Book a Free Consultation →</a></div>`;
  const body = `<section class="page-head"><div class="wrap">${crumbs(crumbItems)}<h1>${esc(ps.title)}</h1><p class="lead">${esc(ps.excerpt)}</p><div class="meta"><span>By ${esc(ps.author)}</span><span><time datetime="${ps.date}">${fmtDate(ps.date)}</time></span>${ps.updated && ps.updated !== ps.date ? `<span>Updated <time datetime="${ps.updated}">${fmtDate(ps.updated)}</time></span>` : ''}<span>${ps.body.minutes} min read</span></div></div></section>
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

export function notFound() {
  const h = head({ title: 'Page not found', description: 'This page could not be found.', path: '/404', robots: 'noindex' });
  const body = `<section class="page-head"><div class="wrap"><div class="eyebrow">Error 404</div><h1>We could not find that page.</h1><p class="lead">It may have moved or been removed. Try the <a href="/blog/">blog</a>, our <a href="/case-studies/">case studies</a> or the <a href="/">home page</a>.</p></div></section>`;
  return page({ active: '', h, body });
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

Sitemap: ${SITE}/sitemap.xml
`;
}
