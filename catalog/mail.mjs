// Email sending. With SMTP settings it sends for real; without them it writes to the console and data/outbox.log.
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { MAIL, DATA_DIR, SITE_URL, SUPPORT_EMAIL } from './config.mjs';
import { esc } from '../build/templates.mjs';

let transport = null;
const getTransport = () => (transport ??= nodemailer.createTransport({
  host: MAIL.host, port: MAIL.port, secure: MAIL.secure, requireTLS: MAIL.requireTls, auth: MAIL.user ? { user: MAIL.user, pass: MAIL.pass } : undefined,
}));

export async function sendMail({ to, bcc, subject, text, html }) {
  if (!MAIL.host) {
    const line = `\n--- ${new Date().toISOString()} ---\nTo: ${to}${bcc ? `\nBcc: ${bcc}` : ''}\nSubject: ${subject}\n\n${text}\n`;
    console.log(line);
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.appendFileSync(path.join(DATA_DIR, 'outbox.log'), line); } catch { /* ignore */ }
    return { dev: true };
  }
  return getTransport().sendMail({ from: MAIL.from, to, bcc: bcc || undefined, subject, text, html });
}

// ---------------------------------------------------------------- the email look
// One layout for every email. Email apps understand only simple HTML: tables, inline styles, no scripts.
// The <style> block adds the phone layout (Gmail, Apple Mail and Outlook apps read it); without it the email still reads well.
const C = { navy: '#12283d', orange: '#ed8136', ink: '#3d5164', muted: '#6b7c8c', line: '#e4e9ee', bg: '#f3f1ed', soft: '#f8fafb' };
const FONT = "Arial,'Helvetica Neue',Helvetica,sans-serif";
const LOGO = () => `${SITE_URL}/assets/brand/maalbecho-box.png`;
const p = (html, extra = '') => `<p style="margin:0 0 16px;font:16px/1.6 ${FONT};color:${C.ink};${extra}">${html}</p>`;

/** A big orange button that works in every email app (also Outlook), full width on phones. */
const button = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="mb-btn" style="margin:8px 0 22px"><tr>
<td align="center" bgcolor="${C.orange}" style="border-radius:10px;background:${C.orange}">
<a href="${esc(href)}" target="_blank" style="display:inline-block;padding:15px 30px;font:bold 16px/1.2 ${FONT};color:${C.navy};text-decoration:none;border-radius:10px">${esc(label)}</a></td></tr></table>`;

/** "Button not working?" box with the plain link. */
const linkBox = href => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 8px"><tr><td style="background:${C.soft};border:1px solid ${C.line};border-radius:10px;padding:12px 14px;font:13px/1.5 ${FONT};color:${C.muted}">
Button not working? Copy this link into your browser:<br><a href="${esc(href)}" style="color:${C.navy};word-break:break-all">${esc(href)}</a></td></tr></table>`;

/** A coloured box for an important message. tone: info | warn | good */
const notice = (html, tone = 'info') => {
  const t = { info: ['#fff4ea', '#f6c9a3', '#6b3410'], warn: ['#fdeceb', '#f2b8b2', '#8a1f14'], good: ['#e9f6ee', '#b5dcc2', '#1b5a33'] }[tone];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr><td style="background:${t[0]};border:1px solid ${t[1]};border-left:4px solid ${t[1]};border-radius:10px;padding:14px 16px;font:15px/1.55 ${FONT};color:${t[2]}">${html}</td></tr></table>`;
};

/** Label / value rows (the enquiry details). On phones each label sits above its value. */
const details = rows => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mb-details" style="margin:0 0 22px;border:1px solid ${C.line};border-radius:12px;border-collapse:separate;overflow:hidden">
${rows.filter(r => r[1]).map(([k, v, raw], i) => `<tr><td class="mb-k" width="120" valign="top" style="padding:12px 16px;${i ? `border-top:1px solid ${C.line};` : ''}background:${C.soft};font:bold 13px/1.5 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:.04em">${esc(k)}</td>
<td class="mb-v" valign="top" style="padding:12px 16px;${i ? `border-top:1px solid ${C.line};` : ''}font:16px/1.5 ${FONT};color:${C.navy};word-break:break-word">${raw ? v : esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>`;

/** Small numbered steps ("what happens next"). */
const steps = list => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px">${list.map((s, i) => `<tr>
<td width="34" valign="top" style="padding:0 0 10px"><div style="width:26px;height:26px;line-height:26px;border-radius:13px;background:${i === 0 ? C.orange : '#fde3cf'};color:${C.navy};font:bold 13px/26px ${FONT};text-align:center">${i + 1}</div></td>
<td valign="top" style="padding:3px 0 10px;font:15px/1.5 ${FONT};color:${C.ink}">${s}</td></tr>`).join('')}</table>`;

/** The frame: logo on top, a white card, a short footer. preheader = the grey line email apps show after the subject. */
function layout({ preheader, eyebrow, title, body, footerNote = 'You get this email because you have an account on Maalbecho Digital Brochure.' }) {
  return `<!DOCTYPE html><html lang="en" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(title)}</title>
<style>
body{margin:0;padding:0;width:100%!important;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}
table{border-collapse:collapse}img{border:0;line-height:100%;outline:none;text-decoration:none}a{color:${C.navy}}
@media only screen and (max-width:620px){
 .mb-outer{padding:16px 10px!important}
 .mb-pad{padding:28px 22px!important}
 .mb-head{padding:18px 22px!important}
 .mb-title{font-size:23px!important;line-height:1.3!important}
 .mb-btn{width:100%!important}.mb-btn td{display:block!important}.mb-btn a{display:block!important;text-align:center!important}
 .mb-details .mb-k,.mb-details .mb-v{display:block!important;width:auto!important}
 .mb-details .mb-k{padding-bottom:2px!important}.mb-details .mb-v{border-top:0!important;padding-top:2px!important}
 .mb-quick td{display:block!important;width:100%!important;padding:0 0 8px!important}
 .mb-hide{display:none!important}
}
</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}"><tr><td align="center" class="mb-outer" style="padding:32px 16px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td class="mb-head" style="background:${C.navy};border-radius:16px 16px 0 0;padding:20px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><a href="${SITE_URL}/" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle" style="background:#ffffff;border-radius:10px;padding:5px 6px"><img src="${LOGO()}" width="40" height="30" alt="" style="display:block;width:40px;height:auto"></td>
<td valign="middle" style="padding-left:12px;font:900 23px/1 ${FONT};letter-spacing:-.5px;color:#ffffff">maalbecho<span style="color:${C.orange}">.</span></td></tr></table></a></td>
<td align="right" valign="middle" class="mb-hide" style="font:bold 11px/1.4 ${FONT};letter-spacing:.12em;text-transform:uppercase;color:#f9b17b">Digital Brochure</td></tr></table></td></tr>
<tr><td style="height:4px;line-height:4px;font-size:0;background:${C.orange}">&nbsp;</td></tr>
<tr><td class="mb-pad" style="background:#ffffff;border-radius:0 0 16px 16px;padding:36px 40px 30px;box-shadow:0 10px 30px rgba(18,40,61,.08)">
${eyebrow ? `<p style="margin:0 0 8px;font:bold 12px/1.4 ${FONT};letter-spacing:.14em;text-transform:uppercase;color:#b85a14">${esc(eyebrow)}</p>` : ''}
<h1 class="mb-title" style="margin:0 0 18px;font:bold 26px/1.25 ${FONT};color:${C.navy}">${esc(title)}</h1>
${body}</td></tr>
<tr><td align="center" style="padding:24px 20px 8px;font:12px/1.6 ${FONT};color:${C.muted}">
${esc(footerNote)}<br>
<a href="${SITE_URL}/tools/help" style="color:${C.muted}">Help guide</a> &nbsp;·&nbsp; <a href="${SITE_URL}/privacy.html" style="color:${C.muted}">Privacy</a> &nbsp;·&nbsp; <a href="${SITE_URL}/" style="color:${C.muted}">maalbecho.com</a><br>
&copy; ${new Date().getFullYear()} Maalbecho &middot; A Team Variance company</td></tr>
</table></td></tr></table></body></html>`;
}
const first = name => esc(String(name || '').trim().split(/\s+/)[0] || 'there');

// ---------------------------------------------------------------- the emails
export const verifyEmail = ({ name, token }) => {
  const link = `${SITE_URL}/tools/verify?token=${token}`;
  return { subject: 'Confirm your email for Maalbecho',
    text: `Hi ${name},\n\nWelcome to Maalbecho. Please confirm your email so your page can go live:\n${link}\n\nThe link works for 3 days.\n\nMaalbecho, a Team Variance company`,
    html: layout({ preheader: 'One click and your page can go online.', eyebrow: 'Welcome to Maalbecho', title: 'Confirm your email',
      body: `${p(`Hi ${first(name)}, thank you for signing up. Please confirm your email address. After that you can put your digital brochure online.`)}
${button(link, 'Confirm my email')}
${steps(['<b>Confirm your email</b> with the button above.', '<b>Finish your page</b>: add your products and photos.', '<b>Press Deploy</b> and share your link on WhatsApp.'])}
${linkBox(link)}${p('This link works for 3 days. If you did not sign up, you can ignore this email.', `font-size:13px;color:${C.muted};margin:14px 0 0`)}` }) };
};

export const resetEmail = ({ name, token }) => {
  const link = `${SITE_URL}/tools/reset?token=${token}`;
  return { subject: 'Reset your Maalbecho password',
    text: `Hi ${name},\n\nUse this link to choose a new password:\n${link}\n\nThe link works for 1 hour. If you did not ask for this, ignore this email: your password stays the same.`,
    html: layout({ preheader: 'Choose a new password. The link works for 1 hour.', eyebrow: 'Password', title: 'Choose a new password',
      body: `${p(`Hi ${first(name)}, we got a request to reset the password of your Maalbecho account. Press the button to choose a new one.`)}
${button(link, 'Choose a new password')}
${notice('<b>Did not ask for this?</b> You can ignore this email. Your password stays the same.')}
${linkBox(link)}${p('For your safety this link works for 1 hour and only once.', `font-size:13px;color:${C.muted};margin:14px 0 0`)}` }) };
};

export const leadEmail = ({ company, lead, dashboardUrl, pageUrl = '' }) => {
  const digits = String(lead.phone || '').replace(/\D/g, '');
  const wa = digits ? `https://wa.me/${digits.length === 10 ? '91' + digits : digits}?text=${encodeURIComponent(`Hello ${lead.name}, thank you for your enquiry${lead.product ? ` about ${lead.product}` : ''}. This is ${company}.`)}` : '';
  const quick = [lead.phone && [`tel:${lead.phone}`, 'Call'], wa && [wa, 'WhatsApp'], lead.email && [`mailto:${lead.email}?subject=${encodeURIComponent(`Your enquiry to ${company}`)}`, 'Reply by email']].filter(Boolean);
  const time = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  return {
    subject: `New enquiry for ${company}${lead.product ? `: ${lead.product}` : ''}`,
    text: `New enquiry on your Maalbecho page.\n\nName: ${lead.name}\nPhone: ${lead.phone}\nEmail: ${lead.email}\nProduct: ${lead.product}\nMessage: ${lead.message}\n\nSee all enquiries: ${dashboardUrl}`,
    html: layout({ preheader: `${lead.name}${lead.product ? ` asked about ${lead.product}` : ' sent you an enquiry'}. Reply fast.`, eyebrow: 'New enquiry', title: `${lead.name} sent you an enquiry`,
      footerNote: `You get this email because a buyer used the enquiry form on the page of ${company}.`,
      body: `${p(`A buyer filled in the enquiry form on your page${pageUrl ? ` <a href="${esc(pageUrl)}" style="color:${C.navy}">${esc(pageUrl.replace(/^https?:\/\//, ''))}</a>` : ''}.`)}
${details([['Name', lead.name], ['Phone', lead.phone ? `<a href="tel:${esc(lead.phone)}" style="color:${C.navy};font-weight:bold">${esc(lead.phone)}</a>` : '', true], ['Email', lead.email ? `<a href="mailto:${esc(lead.email)}" style="color:${C.navy}">${esc(lead.email)}</a>` : '', true], ['Product', lead.product], ['Message', lead.message], ['Came from', lead.source && lead.source !== 'direct' ? lead.source : ''], ['Time', `${time} (India)`]])}
${quick.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="mb-quick" style="margin:0 0 18px"><tr>${quick.map(([href, label]) => `<td style="padding-right:8px" width="${Math.floor(100 / quick.length)}%"><a href="${esc(href)}" style="display:block;text-align:center;padding:12px 10px;border:1px solid ${label === 'WhatsApp' ? '#1fa855' : C.line};border-radius:10px;background:${label === 'WhatsApp' ? '#25d366' : '#ffffff'};font:bold 15px/1.2 ${FONT};color:${label === 'WhatsApp' ? '#ffffff' : C.navy};text-decoration:none">${label}</a></td>`).join('')}</tr></table>` : ''}
${notice('<b>Tip:</b> reply within an hour. Buyers who get a quick call are much more likely to order.')}
${button(dashboardUrl, 'See all enquiries')}` }),
  };
};

export const stoppedEmail = ({ name, company, reason }) => {
  const contact = SUPPORT_EMAIL ? `write to <a href="mailto:${esc(SUPPORT_EMAIL)}" style="color:#8a1f14">${esc(SUPPORT_EMAIL)}</a>` : 'reply to this email';
  return {
    subject: `Your Maalbecho page "${company}" was stopped`,
    text: `Hi ${name},\n\nYour page "${company}" was taken offline by the Maalbecho team.\n\nReason: ${reason}\n\nYour draft is safe. ${SUPPORT_EMAIL ? `If you think this is a mistake, write to ${SUPPORT_EMAIL}.` : 'If you think this is a mistake, reply to this email.'}`,
    html: layout({ preheader: `Your page ${company} is offline for now. Your work is safe.`, eyebrow: 'Important', title: 'Your page is offline for now',
      body: `${p(`Hi ${first(name)}, the Maalbecho team has taken your page <b>${esc(company)}</b> offline. Buyers cannot open it at the moment.`)}
${notice(`<b>Reason:</b> ${esc(reason)}`, 'warn')}
${p('<b>Your work is safe.</b> Everything you made is still in your editor. When the problem is fixed, the page can go online again.')}
${p(`Think this is a mistake? Please ${contact} and tell us what you would like to change.`)}
${button(`${SITE_URL}/tools/app`, 'Open my account')}` }),
  };
};

export const restoredEmail = ({ name, company, live }) => ({
  subject: `Your Maalbecho page "${company}" is back`,
  text: `Hi ${name},\n\nGood news: the stop on your page "${company}" was removed.${live ? ' Your page is live again.' : ' Open the editor and press Deploy.'}`,
  html: layout({ preheader: live ? `${company} is live again.` : `You can put ${company} online again.`, eyebrow: 'Good news', title: 'Your page is back',
    body: `${p(`Hi ${first(name)}, the Maalbecho team has removed the stop on your page <b>${esc(company)}</b>.`)}
${notice(live ? '<b>Your page is live again.</b> Buyers can open it and send enquiries.' : '<b>You can put it online again.</b> Open the editor and press <b>Deploy</b>.', 'good')}
${button(`${SITE_URL}/tools/${live ? 'app' : 'editor'}`, live ? 'Go to my page' : 'Open the editor')}` }),
});

export const reportEmail = ({ company, slug, report }) => {
  const page = `${SITE_URL}/company/${slug}/`;
  return {
    subject: `Report about ${company}: ${report.reason}`,
    text: `A visitor reported a page.\n\nPage: ${page}\nReason: ${report.reason}\nDetails: ${report.details}\nReporter email: ${report.email || '(none)'}\n\nAdmin panel: ${SITE_URL}/tools/admin/reports`,
    html: layout({ preheader: `${company}: ${report.reason}`, eyebrow: 'For the Maalbecho team', title: 'A page was reported',
      footerNote: 'You get this email because your address is set as the Maalbecho support address.',
      body: `${p('A visitor used <b>Report this page</b> on a company page. Please check it in the admin panel.')}
${details([['Company', company], ['Page', `<a href="${esc(page)}" style="color:${C.navy}">${esc(page.replace(/^https?:\/\//, ''))}</a>`, true], ['Reason', report.reason], ['Details', report.details], ['Reporter', report.email || 'Not given']])}
${button(`${SITE_URL}/tools/admin/reports`, 'Open the reports')}` }),
  };
};
