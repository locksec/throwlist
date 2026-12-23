import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdReasons, MOST_ADDED, MOST_REMOVED, parseRanks, POPULAR } from '../src/gate.js';

const ranks = parseRanks(Array.from({ length: POPULAR + 5 }, (_, i) => `${i + 1},site${i + 1}.example`).join('\r\n'));
const many = (/** @type {number} */ n, /** @type {string} */ name) => Array.from({ length: n }, (_, i) => `${name}${i}.example`);
const before = many(1000, 'old');

test('a usual week merges by itself', () => {
  assert.deepEqual(holdReasons({ before, after: [...before.slice(50), ...many(MOST_ADDED, 'new')], ranks }), []);
});
test('a popular site waits, and one past the ranking does not', () => {
  assert.equal(ranks.size, POPULAR);
  assert.deepEqual(holdReasons({ before, after: [...before, 'site4699.example', `site${POPULAR + 1}.example`], ranks }), ['site4699.example is a popular site (number 4699)']);
});
test('a site already listed is not asked about again', () => {
  assert.deepEqual(holdReasons({ before: [...before, 'site7.example'], after: [...before, 'site7.example'], ranks }), []);
});
test("a provider's own name waits, a lookalike does not", () => {
  assert.deepEqual(holdReasons({ before, after: [...before, 'yahoo.co.uk', '2002gmail.com', 'gmail.cleantempmail.com'], ranks }), ['yahoo.co.uk may be a real mail provider']);
});
test('too many changes wait', () => {
  assert.equal(holdReasons({ before, after: [...before, ...many(MOST_ADDED + 1, 'new')], ranks }).length, 1);
  assert.equal(holdReasons({ before, after: before.slice(MOST_REMOVED + 1), ranks }).length, 1);
});
test('no ranking, no merge', () => {
  assert.deepEqual(holdReasons({ before, after: before, ranks: new Map() }), ['the ranking of popular sites could not be read']);
});
