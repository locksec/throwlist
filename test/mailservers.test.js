import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serviceBehind, throwawayServers } from '../src/mailservers.js';

const entries = [
  { service: 'DropMail', servers: ['mx.dropmail.me'] },
  { service: 'Priyo', servers: ['fr.priyohost.net'], by_address: false },
];

test('a server is known by its name or its address', () => {
  const s = throwawayServers(entries, new Map([['mx.dropmail.me', ['192.0.2.1']]]));
  assert.equal(serviceBehind(s, ['mx.dropmail.me']), 'DropMail');
  assert.equal(serviceBehind(s, ['mail.emltmp.com'], new Map([['mail.emltmp.com', ['192.0.2.1']]])), 'DropMail');
  assert.equal(serviceBehind(s, ['mail.elsewhere.com'], new Map([['mail.elsewhere.com', ['192.0.2.2']]])), null);
  assert.equal(serviceBehind(s, ['mail.unanswered.com'], new Map([['mail.unanswered.com', null]])), null);
  assert.equal(serviceBehind(s, []), null);
});

test('a server on shared hosting counts by name only', () => {
  const s = throwawayServers(entries, new Map([['fr.priyohost.net', ['192.0.2.3']]]));
  assert.equal(serviceBehind(s, ['fr.priyohost.net']), 'Priyo');
  assert.equal(serviceBehind(s, ['mail.bakery.com'], new Map([['mail.bakery.com', ['192.0.2.3']]])), null);
});

test('an address a real mail provider uses, or nobody owns, is never matched', () => {
  const provider = throwawayServers(entries, new Map([['mx.dropmail.me', ['192.0.2.1']]]), new Set(['192.0.2.1']));
  assert.equal(provider.addresses.size, 0);
  assert.deepEqual(provider.shared, ['mx.dropmail.me']);
  assert.equal(serviceBehind(provider, ['mx.dropmail.me']), 'DropMail', 'its name still counts');
  for (const a of ['127.0.0.1', '0.0.0.0', '10.0.0.1', '192.168.1.1', '172.20.0.1', '169.254.1.1', '255.255.255.255']) {
    assert.equal(throwawayServers(entries, new Map([['mx.dropmail.me', [a]]])).addresses.size, 0, a);
  }
});
