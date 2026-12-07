// Email: every message goes into the outbox table first, then a background worker sends it with retries.
// A lead or sign-up is never lost because the email service is slow or down.
// Without SMTP_URL (development) messages are printed to the log and marked sent.
import nodemailer from 'nodemailer';
import { outbox } from './db.mjs';
import { SMTP_URL, MAIL_FROM, SITE_URL, BASE, SUPPORT_EMAIL, TEST } from './config.mjs';

let transport = null;
if (SMTP_URL) transport = nodemailer.createTransport(SMTP_URL);

const escH = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wrapHtml = (title, bodyHtml) => `<!DOCTYPE html><html><body style="margin:0;background:#faf7f2;font:15px/1.6 Arial,sans-serif;color:#12283d">
<div style="max-width:560px;margin:0 auto;padding:24px"><div style="font:800 24px Arial,sans-serif">maalbecho<span style="color:#ed8136">.</span></div>
<div style="background:#fff;border:1px solid #dce3e8;border-radius:12px;padding:22px;margin-top:14px"><h1 style="font-size:20px;margin:0 0 12px">${escH(title)}</h1>${bodyHtml}</div>
<p style="font-size:12px;color:#607080">Maalbecho Digital Catalog · Questions? Write to ${escH(SUPPORT_EMAIL)}</p></div></body></html>`;
const btn = (href, label) => `<p><a href="${escH(href)}" style="display:inline-block;background:#ed8136;color:#12283d;font-weight:700;text-decoration:none;padding:12px 20px;border-radius:8px">${escH(label)}</a></p>`;

export function queue({ to, subject, text, html, replyTo }) {
  if (!to) return;
  outbox.add({ to, subject, text, html, replyTo });
  if (!TEST) setImmediate(() => { flush().catch(() => {}); });
}

let busy = false;
export async function flush() {
  if (busy) return; busy = true;
  try {
    for (const m of outbox.due()) {
      try {
        if (transport) await transport.sendMail({ from: MAIL_FROM, to: m.to_addr, subject: m.subject, text: m.text, html: m.html || undefined, replyTo: m.reply_to || undefined });
        else if (!TEST) console.log(`\n[mail] to=${m.to_addr} subject=${m.subject}\n${m.text}\n`);
        outbox.sent(m.id);
      } catch (e) {
        outbox.failed(m.id, e.message, m.attempts);
        console.error(`[mail] send failed (${m.attempts + 1}): ${e.message}`);
      }
    }
  } finally { busy = false; }
}
export function startWorker() { setInterval(() => { flush().catch(() => {}); }, 20000).unref(); }

// ---------- Messages ----------
export function sendVerify(to, name, token) {
  const link = `${SITE_URL}${BASE}/verify?t=${token}`;
  queue({ to, subject: 'Confirm your email for Maalbecho Digital Catalog',
    text: `Hi ${name},\n\nPlease confirm your email so your catalog page can go live:\n${link}\n\nThe link works for 48 hours. If you did not sign up, ignore this email.`,
    html: wrapHtml('Confirm your email', `<p>Hi ${escH(name)},</p><p>Please confirm your email so your catalog page can go live.</p>${btn(link, 'Confirm my email')}<p style="font-size:13px;color:#607080">The link works for 48 hours. If you did not sign up, ignore this email.</p>`) });
}
export function sendReset(to, name, token) {
  const link = `${SITE_URL}${BASE}/reset?t=${token}`;
  queue({ to, subject: 'Reset your Maalbecho Digital Catalog password',
    text: `Hi ${name},\n\nUse this link to choose a new password:\n${link}\n\nThe link works for 1 hour. If you did not ask for this, ignore this email.`,
    html: wrapHtml('Reset your password', `<p>Hi ${escH(name)},</p><p>Use this button to choose a new password.</p>${btn(link, 'Choose a new password')}<p style="font-size:13px;color:#607080">The link works for 1 hour. If you did not ask for this, ignore this email.</p>`) });
}
const KIND = { form: 'Enquiry form', enquire: 'Product enquiry', brochure: 'Brochure download' };
export function sendLead(to, company, lead, copyTo) {
  const rows = [['Name', lead.name], ['Phone', lead.phone], ['Email', lead.email], ['Product', lead.product_name], ['Message', lead.message], ['Came from', KIND[lead.kind] + (lead.src && lead.src !== 'direct' ? ` (link shared on ${lead.src})` : '')]].filter(r => r[1]);
  const text = `New enquiry for ${company.name}\n\n${rows.map(r => `${r[0]}: ${r[1]}`).join('\n')}\n\nSee all your leads: ${SITE_URL}${BASE}/app/leads\nReply fast: buyers usually choose the first seller who calls back.`;
  const html = wrapHtml(`New enquiry for ${company.name}`, `<table style="border-collapse:collapse;width:100%">${rows.map(r => `<tr><td style="padding:6px 10px 6px 0;color:#607080;vertical-align:top">${escH(r[0])}</td><td style="padding:6px 0"><b>${escH(r[1]).replace(/\n/g, '<br>')}</b></td></tr>`).join('')}</table>
${lead.phone ? btn(`tel:${lead.phone}`, `Call ${lead.name}`) : ''}<p><a href="${escH(`${SITE_URL}${BASE}/app/leads`)}">See all your leads</a></p><p style="font-size:13px;color:#607080">Tip: buyers usually choose the first seller who calls back.</p>`);
  const subject = `New enquiry: ${lead.name}${lead.product_name ? ` · ${lead.product_name}` : ''}`;
  queue({ to, subject, text, html, replyTo: lead.email || '' });
  if (copyTo) queue({ to: copyTo, subject: `[copy] ${company.name}: ${subject}`, text, html });
}
export function sendStopped(to, company, reason) {
  queue({ to, subject: `Your Maalbecho catalog page was switched off`,
    text: `Hi,\n\nThe Maalbecho team switched off the page for ${company.name}.\n\nReason: ${reason}\n\nIf you think this is a mistake, reply to ${SUPPORT_EMAIL}.`,
    html: wrapHtml('Your page was switched off', `<p>The Maalbecho team switched off the page for <b>${escH(company.name)}</b>.</p><p><b>Reason:</b> ${escH(reason)}</p><p>If you think this is a mistake, write to ${escH(SUPPORT_EMAIL)}.</p>`) });
}
export function sendReport(company, report) {
  queue({ to: SUPPORT_EMAIL, subject: `Page reported: ${company.name} (${company.slug})`,
    text: `Reason: ${report.reason}\nMessage: ${report.message || '-'}\nReporter: ${report.reporter_email || '-'}\nPage: ${SITE_URL}/manufacturers/${company.slug}/\nAdmin: ${SITE_URL}${BASE}/admin/companies/${company.id}` });
}
