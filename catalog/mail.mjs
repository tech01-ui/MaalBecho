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

// Simple branded wrapper for every email.
const wrap = (title, inner) => `<div style="font:16px/1.6 Arial,sans-serif;color:#12283d;max-width:520px;margin:auto;padding:24px">
<div style="font-weight:900;font-size:24px;letter-spacing:-1px;margin-bottom:18px">maalbecho<span style="color:#ed8136">.</span></div>
<h2 style="margin:0 0 12px;font-size:20px">${esc(title)}</h2>${inner}
<p style="color:#607080;font-size:13px;margin-top:28px">Maalbecho, a Team Variance company. If you did not ask for this email, you can ignore it.</p></div>`;
const button = (href, label) => `<p><a href="${esc(href)}" style="display:inline-block;background:#ed8136;color:#12283d;padding:12px 22px;border-radius:7px;font-weight:700;text-decoration:none">${esc(label)}</a></p>
<p style="color:#607080;font-size:13px">Or copy this link:<br>${esc(href)}</p>`;

export const verifyEmail = ({ name, token }) => {
  const link = `${SITE_URL}/tools/verify?token=${token}`;
  return { subject: 'Confirm your email for Maalbecho', text: `Hi ${name},\n\nPlease confirm your email so your page can go live:\n${link}\n\nThe link works for 3 days.`,
    html: wrap('Confirm your email', `<p>Hi ${esc(name)}, please confirm your email so your page can go live.</p>${button(link, 'Confirm my email')}`) };
};
export const resetEmail = ({ name, token }) => {
  const link = `${SITE_URL}/tools/reset?token=${token}`;
  return { subject: 'Reset your Maalbecho password', text: `Hi ${name},\n\nUse this link to choose a new password:\n${link}\n\nThe link works for 1 hour.`,
    html: wrap('Choose a new password', `<p>Hi ${esc(name)}, use the button to choose a new password. The link works for 1 hour.</p>${button(link, 'Choose new password')}`) };
};
export const leadEmail = ({ company, lead, dashboardUrl }) => ({
  subject: `New enquiry for ${company}${lead.product ? `: ${lead.product}` : ''}`,
  text: `New enquiry on your Maalbecho page.\n\nName: ${lead.name}\nPhone: ${lead.phone}\nEmail: ${lead.email}\nProduct: ${lead.product}\nMessage: ${lead.message}\n\nSee all enquiries: ${dashboardUrl}`,
  html: wrap('New enquiry on your page', `<table style="border-collapse:collapse;font-size:15px">${[['Name', lead.name], ['Phone', lead.phone], ['Email', lead.email], ['Product', lead.product], ['Message', lead.message]]
    .filter(r => r[1]).map(r => `<tr><td style="padding:4px 14px 4px 0;color:#607080">${r[0]}</td><td style="padding:4px 0"><b>${esc(r[1])}</b></td></tr>`).join('')}</table>${button(dashboardUrl, 'See all enquiries')}`),
});

export const stoppedEmail = ({ name, company, reason }) => ({
  subject: `Your Maalbecho page "${company}" was stopped`,
  text: `Hi ${name},

Your page "${company}" was taken offline by the Maalbecho team.

Reason: ${reason}

Your draft is safe. ${SUPPORT_EMAIL ? `If you think this is a mistake, write to ${SUPPORT_EMAIL}.` : 'If you think this is a mistake, reply to this email.'}`,
  html: wrap('Your page was stopped', `<p>Hi ${esc(name)}, your page <b>${esc(company)}</b> was taken offline by the Maalbecho team.</p><p><b>Reason:</b> ${esc(reason)}</p><p>Your draft is safe. ${SUPPORT_EMAIL ? `If you think this is a mistake, write to ${esc(SUPPORT_EMAIL)}.` : 'If you think this is a mistake, reply to this email.'}</p>`),
});
export const restoredEmail = ({ name, company, live }) => ({
  subject: `Your Maalbecho page "${company}" is back`,
  text: `Hi ${name},

Good news: the stop on your page "${company}" was removed.${live ? ' Your page is live again.' : ' Open the editor and press Put online.'}`,
  html: wrap('Your page is back', `<p>Hi ${esc(name)}, the stop on <b>${esc(company)}</b> was removed. ${live ? 'Your page is live again.' : 'Open the editor and press Put online.'}</p>${button(`${SITE_URL}/tools/app`, 'Go to my page')}`),
});
export const reportEmail = ({ company, slug, report }) => ({
  subject: `Report about ${company}: ${report.reason}`,
  text: `A visitor reported a page.

Page: ${SITE_URL}/manufacturers/${slug}/
Reason: ${report.reason}
Details: ${report.details}
Reporter email: ${report.email || '(none)'}

Admin panel: ${SITE_URL}/tools/admin/reports`,
  html: wrap('A page was reported', `<p><b>${esc(company)}</b> (${esc(slug)})</p><p><b>Reason:</b> ${esc(report.reason)}</p>${report.details ? `<p>${esc(report.details)}</p>` : ''}<p>Reporter: ${esc(report.email || 'not given')}</p>${button(`${SITE_URL}/tools/admin/reports`, 'Open the admin panel')}`),
});
