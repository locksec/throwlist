import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALWAYS_LISTED, holdReasons, MOST_ADDED, MOST_REMOVED, most } from '../src/gate.js';
import { hasProviderName, parseRanks, POPULAR } from '../src/popular.js';

const ranks = parseRanks(Array.from({ length: POPULAR + 5 }, (_, i) => `${i + 1},site${i + 1}.example`).join('\r\n'));
const many = (/** @type {number} */ n, /** @type {string} */ name) => Array.from({ length: n }, (_, i) => `${name}${i}.example`);
const before = [...ALWAYS_LISTED, ...many(1000, 'old')];
const today = '2026-10-08';

/** @param {string[]} after @param {Partial<Parameters<typeof holdReasons>[0]>} [extra] */
const reasons = (after, extra = {}) => holdReasons({ before, after, ranks, today, dns: { asked: 100_000, unanswered: 900, checked: today }, sources: { read: 7, total: 7 }, ...extra });

test('a usual week publishes by itself', () => {
  assert.deepEqual(reasons([...before.slice(0, -50), ...many(1000, 'new')]), []);
});
test('a popular site waits, and one past the ranking or a known service does not', () => {
  assert.equal(ranks.size, POPULAR);
  assert.deepEqual(reasons([...before, 'site4699.example', `site${POPULAR + 1}.example`]), ['site4699.example is a popular site (number 4699)']);
  assert.deepEqual(reasons([...before, 'site4699.example'], { services: new Set(['m.site4699.example']) }), []);
});
test("a provider's own name waits, a lookalike does not", () => {
  assert.deepEqual(reasons([...before, 'yahoo.co.uk', '2002gmail.com', 'gmail.cleantempmail.com']), ['yahoo.co.uk may be a real mail provider']);
  assert.equal(hasProviderName('gmx.net'), true);
});
test('too many changes wait, and the limit grows with the list', () => {
  assert.equal(reasons([...before, ...many(MOST_ADDED.floor + 1, 'new')]).length, 1);
  assert.equal(reasons(before.slice(0, -(MOST_REMOVED.floor + 1))).length, 1);
  assert.equal(most(MOST_ADDED, 20_000), 2400);
});
test('a run that learned nothing never merges', () => {
  assert.deepEqual(reasons(before, { ranks: new Map() }), ['the ranking of popular sites could not be read']);
  assert.deepEqual(reasons(before, { dns: null }), ['no mail servers were checked']);
  assert.deepEqual(reasons(before, { dns: { asked: 100, unanswered: 100, checked: today } }), ['DNS did not answer for 100 of 100 domains']);
  assert.deepEqual(reasons(before, { dns: { asked: 100, unanswered: 0, checked: '2026-10-01' } }), ['the mail server check is from 2026-10-01']);
  assert.deepEqual(reasons(before, { sources: { read: 0, total: 7 } }), ['only 0 of 7 lists could be read']);
});
test('a list without the best known throwaway services is broken', () => {
  assert.deepEqual(reasons(before.filter(d => d !== 'mailinator.com')), ['mailinator.com is missing, so something is wrong']);
});
