import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lookupAddresses, lookupAll, lookupMail } from '../src/mx.js';

/** @param {string} code */
const fails = code => async () => { throw Object.assign(new Error(code), { code }); };

test('mail servers come most preferred first, in lowercase, without a trailing dot', async () => {
  const resolver = { resolveMx: async () => [{ priority: 20, exchange: 'Backup.Example.' }, { priority: 5, exchange: 'MX.Example' }] };
  assert.deepEqual(await lookupMail(/** @type {any} */ (resolver), 'x.com'), ['mx.example', 'backup.example']);
});

test('no answer is not the same as no mail', async () => {
  assert.deepEqual(await lookupMail(/** @type {any} */ ({ resolveMx: async () => [{ priority: 0, exchange: '.' }] }), 'x.com'), [], 'a null MX');
  assert.deepEqual(await lookupMail(/** @type {any} */ ({ resolveMx: fails('ENOTFOUND') }), 'x.com'), []);
  assert.deepEqual(await lookupMail(/** @type {any} */ ({ resolveMx: fails('ENODATA') }), 'x.com'), []);
  assert.equal(await lookupMail(/** @type {any} */ ({ resolveMx: fails('ETIMEOUT') }), 'x.com'), null);
  assert.equal(await lookupMail(/** @type {any} */ ({ resolveMx: fails('ESERVFAIL') }), 'x.com'), null);
  assert.equal(await lookupAddresses(/** @type {any} */ ({ resolve4: fails('ETIMEOUT') }), 'x.com'), null);
});

test('an unanswered question is asked once more, unless nearly all went unanswered', async () => {
  /** @type {string[]} */
  const asked = [];
  const flaky = async (/** @type {unknown} */ _, /** @type {string} */ name) => {
    asked.push(name);
    return name === 'b' && asked.filter(n => n === 'b').length === 1 ? null : [name];
  };
  const r = await lookupAll(['a', 'b', 'c', 'c'], flaky);
  assert.deepEqual(r.get('b'), ['b']);
  assert.equal(asked.length, 4);

  let calls = 0;
  const dead = await lookupAll(['a', 'b', 'c'], async () => (calls++, null));
  assert.equal(calls, 3);
  assert.deepEqual([...dead.values()], [null, null, null]);
});
