// Tests that need no database: sign-up checks, page addresses, passwords, signed form tokens, rate limits, emails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSignup, normalizePhone, isPhone, normalizeEmail, isEmail, CATEGORIES } from '../validate.mjs';
import { freeSlug, slugProblem, slugFromName, RESERVED } from '../slug.mjs';
import { hashPassword, verifyPassword, passwordProblem, formToken, formTokenOk, limiter, ipHash, csrfFor } from '../security.mjs';
import { verifyEmail, resetEmail, leadEmail } from '../mail.mjs';

const good = { name: 'Asha Sharma', email: ' Asha@Example.COM ', phone: '+91 98765-43210', company: 'Sharma Steel Works', city: 'Pune', state: 'Maharashtra',
  category: CATEGORIES[0], password: 'a-long-password', password2: 'a-long-password', terms: '1' };

test('sign-up: good input is accepted and cleaned', () => {
  const { values, errors } = validateSignup(good);
  assert.deepEqual(errors, []);
  assert.equal(values.email, 'asha@example.com');
  assert.equal(values.phone, '+919876543210');
});

test('sign-up: each missing or wrong field gives a plain message', () => {
  const { errors, fields } = validateSignup({ name: '', email: 'nope', phone: '12', company: '', password: 'short', terms: '' });
  assert.deepEqual(Object.keys(fields).sort(), ['email', 'name', 'password', 'phone', 'terms']); // one message under each wrong field
  assert.equal(errors.length, 5); // the company name is not asked at sign-up (it comes in the quick setup)
  assert.ok(fields.email.includes('valid email') && fields.phone.includes('mobile number') && fields.password.includes('8') && fields.terms.includes('Rules'));
});

test('sign-up: only five things are needed; city, state and kind of work come later; one password of 8+', () => {
  const { errors } = validateSignup({ name: 'Asha', email: 'a@b.in', phone: '98765 43210', company: 'Sharma Steel', password: 'eight888', terms: '1' });
  assert.deepEqual(errors, []);
  assert.ok(validateSignup({ ...good, password: 'seven77' }).fields.password);
});

test('sign-up: control characters and very long text are cut', () => {
  const { values } = validateSignup({ ...good, name: 'A\u0000b\n' + 'x'.repeat(500), company: 'Co\tmpany' });
  assert.ok(values.name.length <= 80);
  assert.equal(values.company, 'Co mpany');
});

test('phone and email helpers', () => {
  // every way of writing an Indian number ends up the same, so duplicates, search and WhatsApp links work
  for (const v of ['98765 43210', '098765 43210', '91 98765 43210', '+91-98765-43210', '0091 98765 43210', '(+91) 98765 43210']) assert.equal(normalizePhone(v), '+919876543210', v);
  assert.equal(normalizePhone('(022) 2345 6789'), '+912223456789'); // landline with STD code
  assert.equal(normalizePhone('+1 415 555 0100'), '+14155550100');
  assert.ok(isPhone(normalizePhone('9876543210')) && isPhone('+14155550100'));
  for (const v of ['12345', '12345678', '+91 98765', '+91 0876543210']) assert.ok(!isPhone(normalizePhone(v)), v);
  assert.equal(normalizeEmail('  A@B.IN '), 'a@b.in');
  assert.ok(isEmail('a@b.in') && !isEmail('a@b') && !isEmail('a b@c.in'));
});

test('slug: made from the company name', async () => {
  assert.equal(slugFromName('Sharma Steel Works Pvt. Ltd.'), 'sharma-steel-works-pvt-ltd');
  assert.equal(await freeSlug('Sharma Steel', async () => false), 'sharma-steel');
});

test('slug: a taken address gets a number', async () => {
  const taken = new Set(['sharma-steel', 'sharma-steel-2']);
  assert.equal(await freeSlug('Sharma Steel', async s => taken.has(s)), 'sharma-steel-3');
});

test('slug: reserved words and symbols are refused', async () => {
  for (const w of ['Admin', 'Login', 'Maalbecho', 'Blog']) await assert.rejects(() => freeSlug(w, async () => false), /kept by Maalbecho/);
  assert.match(await freeSlug('!!!', async () => false), /^company-[a-f0-9]{4}$/); // only symbols: a neutral address
  assert.ok(slugProblem('ab'));
  assert.ok(RESERVED.has('tools') && slugProblem('ab') && slugProblem('good-name') === '');
});

test('slug: a name in Hindi or Gujarati still gets an address (city and kind of work)', async () => {
  assert.equal(await freeSlug('शर्मा स्टील वर्क्स', async () => false, ['Pune Metals', 'Pune']), 'pune-metals');
  assert.equal(await freeSlug('શાહ ટેક્સટાઇલ', async s => s === 'surat-textiles', ['Surat Textiles', 'Surat']), 'surat-textiles-2');
  assert.match(await freeSlug('शर्मा', async () => false, ['', 'ab']), /^company-[a-f0-9]{4}$/);
});

test('slug: accented and mixed text is made safe', async () => {
  assert.equal(await freeSlug('Café & Sons / Ltd', async () => false), 'cafe-and-sons-ltd');
});

test('passwords: hash is not plain, right password passes, wrong fails', async () => {
  const h = await hashPassword('correct horse battery');
  assert.ok(h.startsWith('scrypt$') && !h.includes('correct'));
  assert.equal(await verifyPassword('correct horse battery', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
  assert.equal(await verifyPassword('anything', undefined), false); // unknown account: still no crash, still false
  assert.ok(passwordProblem('short') && !passwordProblem('long enough pw'));
});

test('form tokens: right purpose passes, other purpose, old and forged tokens fail', () => {
  const now = Date.now(), tok = formToken('signup', now);
  assert.equal(formTokenOk(tok, 'signup', now + 1000), true);
  assert.equal(formTokenOk(tok, 'login', now + 1000), false);
  assert.equal(formTokenOk(tok, 'signup', now + 3 * 3600 * 1000), false);
  assert.equal(formTokenOk(tok.replace(/.$/, c => (c === 'a' ? 'b' : 'a')), 'signup', now + 1000), false);
  assert.equal(formTokenOk('', 'signup'), false);
});

test('csrf token depends on the session', () => {
  assert.notEqual(csrfFor('a'), csrfFor('b'));
  assert.equal(csrfFor('a'), csrfFor('a'));
});

test('rate limiter: blocks after the limit and clears', () => {
  const l = limiter({ max: 3, windowMs: 60000 });
  assert.deepEqual([l.take('x'), l.take('x'), l.take('x'), l.take('x')], [true, true, true, false]);
  assert.equal(l.take('y'), true);
  const f = limiter({ max: 2, windowMs: 60000 });
  f.fail('ip'); assert.equal(f.blocked('ip'), false); f.fail('ip'); assert.equal(f.blocked('ip'), true); f.clear('ip'); assert.equal(f.blocked('ip'), false);
});

test('ip is stored only as a short hash', () => {
  assert.equal(ipHash('1.2.3.4').length, 16);
  assert.ok(!ipHash('1.2.3.4').includes('1.2.3.4'));
});

test('emails: links use the site address and text is escaped', () => {
  const v = verifyEmail({ name: '<b>Asha</b>', token: 'abc' });
  assert.ok(v.text.includes('/tools/verify?token=abc') && !v.html.includes('<b>Asha</b>'));
  assert.ok(resetEmail({ name: 'A', token: 'xyz' }).html.includes('/tools/reset?token=xyz'));
  const l = leadEmail({ company: 'Co', lead: { name: '<script>x</script>', phone: '1', email: '', product: 'Pipe', message: 'Hi' }, dashboardUrl: 'https://maalbecho.com/tools/app' });
  assert.ok(!l.html.includes('<script>') && l.subject.includes('Pipe'));
});

test('emails: all six use the same responsive layout, have a text version, and escape what people typed', async () => {
  const M = await import('../mail.mjs');
  const bad = '<script>x</script>';
  const all = [
    M.verifyEmail({ name: bad, token: 't' }), M.resetEmail({ name: bad, token: 't' }),
    M.leadEmail({ company: bad, lead: { name: bad, phone: '+919876543210', email: 'r@x.in', product: bad, message: bad, source: 'whatsapp' }, dashboardUrl: 'https://maalbecho.com/tools/leads', pageUrl: 'https://maalbecho.com/company/x/' }),
    M.stoppedEmail({ name: bad, company: bad, reason: bad }), M.restoredEmail({ name: bad, company: bad, live: false }),
    M.reportEmail({ company: bad, slug: 'x', report: { reason: bad, details: bad, email: '' } }),
  ];
  for (const e of all) {
    assert.ok(e.subject && e.text && e.html, 'subject, text and html');
    assert.match(e.html, /<meta name="viewport" content="width=device-width,initial-scale=1">/);
    assert.match(e.html, /@media only screen and \(max-width:620px\)/); // phone layout
    assert.match(e.html, /maalbecho-box\.png/); assert.match(e.html, /A Team Variance company/);
    assert.doesNotMatch(e.html, /<script>/);
  }
  const lead = all[2].html;
  assert.match(lead, /href="tel:\+919876543210"/); assert.match(lead, /href="https:\/\/wa\.me\/919876543210\?text=/); assert.match(lead, /href="mailto:r@x\.in/);
});
