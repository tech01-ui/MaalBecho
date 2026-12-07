// The email settings accept both naming styles (SMTP_* and MAIL_*), and encryption words map to the right connection mode.
import test from 'node:test';
import assert from 'node:assert/strict';

const load = async env => {
  for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_ENCRYPTION', 'SMTP_SECURE', 'MAIL_HOST', 'MAIL_PORT', 'MAIL_USERNAME', 'MAIL_PASSWORD', 'MAIL_ENCRYPTION', 'MAIL_FROM']) delete process.env[k];
  Object.assign(process.env, env);
  return (await import('../config.mjs?x=' + Math.random())).MAIL;
};

test('mail settings: MAIL_* names (like a Laravel .env) work, tls = start plain then upgrade', async () => {
  const m = await load({ MAIL_HOST: 'smtp-relay.example.com', MAIL_PORT: '587', MAIL_USERNAME: 'me@example.com', MAIL_PASSWORD: 'secret', MAIL_ENCRYPTION: 'tls' });
  assert.deepEqual({ host: m.host, port: m.port, secure: m.secure, requireTls: m.requireTls, user: m.user, pass: m.pass }, { host: 'smtp-relay.example.com', port: 587, secure: false, requireTls: true, user: 'me@example.com', pass: 'secret' });
});

test('mail settings: SMTP_* names work and win when both are given', async () => {
  const m = await load({ SMTP_HOST: 'a.example.com', MAIL_HOST: 'b.example.com', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_FROM: 'Maalbecho <x@example.com>' });
  assert.equal(m.host, 'a.example.com'); assert.equal(m.user, 'u'); assert.equal(m.from, 'Maalbecho <x@example.com>'); assert.equal(m.port, 587); assert.equal(m.requireTls, false);
});

test('mail settings: ssl or port 465 means an encrypted connection from the start; no host means no sending', async () => {
  assert.equal((await load({ MAIL_HOST: 'h', MAIL_ENCRYPTION: 'ssl' })).secure, true);
  assert.equal((await load({ SMTP_HOST: 'h', SMTP_PORT: '465' })).secure, true);
  const none = await load({}); assert.equal(none.host, ''); assert.match(none.from, /Maalbecho/);
});
