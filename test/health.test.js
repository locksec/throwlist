import assert from 'node:assert/strict';
import { test } from 'node:test';
import { healthProblems, updateHealth } from '../src/health.js';
import { issueAction } from '../src/problems.js';

/** @type {any[]} */
const sources = [{ id: 'watcher', format: 'lines', observed: true, changes_within: 7 }, { id: 'slow', format: 'lines', observed: false }, { id: 'ours', format: 'observations', observed: true }];
const empty = { sources: {}, crawls: {} };
const quiet = { sources, failures: new Map(), services: [], lostServers: [], sharedServers: [] };
/** @param {string} today @param {Record<string, string>} prints @param {Record<string, number>} [crawls] */
const run = (today, prints, crawls = {}) => ({ today, sources: new Map(Object.entries(prints).map(([id, fingerprint]) => [id, { count: 10, fingerprint }])), crawls: new Map(Object.entries(crawls)) });

test('a source that is read but never changes is reported as frozen', () => {
  let h = updateHealth(empty, run('2026-10-01', { watcher: 'a', slow: 'a' }));
  h = updateHealth(h, run('2026-10-08', { watcher: 'a', slow: 'a' }));
  assert.deepEqual(healthProblems({ ...quiet, health: h, today: '2026-10-08' }), []);
  h = updateHealth(h, run('2026-10-15', { watcher: 'a', slow: 'a' }));
  assert.deepEqual(healthProblems({ ...quiet, health: h, today: '2026-10-15' }), ['watcher has not changed since 2026-10-01. It normally changes within 7 days, so it may have stopped.']);
  h = updateHealth(h, run('2026-10-22', { watcher: 'b', slow: 'a' }));
  assert.deepEqual(healthProblems({ ...quiet, health: h, today: '2026-10-22' }), []);
});

test('one failed week is quiet, two in a row are not', () => {
  const h = updateHealth(empty, run('2026-10-01', { watcher: 'a', slow: 'a' }));
  const failures = new Map([['slow', 'HTTP 503']]);
  const fresh = (/** @type {string} */ day) => updateHealth(h, run(day, { watcher: day }));
  assert.deepEqual(healthProblems({ ...quiet, failures, health: fresh('2026-10-08'), today: '2026-10-08' }), []);
  assert.deepEqual(healthProblems({ ...quiet, failures, health: fresh('2026-10-15'), today: '2026-10-15' }), ['slow was last read on 2026-10-01: HTTP 503.']);
});

test('a crawl that vanishes from the aggregator is reported, then forgotten', () => {
  const start = updateHealth(empty, run('2026-10-01', { watcher: '1', slow: 'a' }, { Yopmail: 40, Tiny: 2 }));
  const later = (/** @type {string} */ day) => healthProblems({ ...quiet, health: updateHealth(start, run(day, { watcher: day, slow: 'a' })), today: day });
  assert.deepEqual(later('2026-10-15'), ["The aggregator's Yopmail crawl has found nothing since 2026-10-01. It had 40 domains."]);
  assert.deepEqual(later('2026-12-15'), []);
});

test('a reader that stopped working is reported, a manual or dead service is not', () => {
  const service = { id: 'x.com', name: '', url: '', robots: 'allowed', automated: 'unknown', checked: '2026-10-01' };
  const services = /** @type {any[]} */ ([{ ...service, read: 'api', status: 'active' }, { ...service, id: 'y.com', read: 'manual', status: 'active' }, { ...service, id: 'z.com', read: 'page', status: 'dead' }]);
  const health = updateHealth(empty, run('2026-10-20', { watcher: 'a', slow: 'a' }));
  assert.deepEqual(healthProblems({ ...quiet, services, health, today: '2026-10-20' }), ['The reader for x.com last worked on 2026-10-01. Mend it, or set it to read: manual in services.yml.']);
});

test('one issue: opened, commented on only for news, and closed', () => {
  assert.deepEqual(issueAction({ problems: [], open: null, today: '2026-10-08' }), { action: 'none' });
  const made = issueAction({ problems: ['a'], open: null, today: '2026-10-08' });
  assert.equal(made.action, 'create');
  const open = { number: 7, body: 'body' in made ? made.body : '' };
  assert.equal(issueAction({ problems: ['a'], open, today: '2026-10-15' }).action, 'none', 'nothing new, no email');
  const more = issueAction({ problems: ['a', 'b'], open, today: '2026-10-15' });
  assert.equal(more.action, 'comment');
  assert.match('comment' in more ? more.comment : '', /^New on 2026-10-15:\n\n- b$/);
  const both = { number: 7, body: 'body' in more ? more.body : '' };
  assert.deepEqual(issueAction({ problems: ['a'], open: both, today: '2026-10-22' }), { action: 'edit', body: open.body, comment: '' }, 'one is mended');
  assert.equal(issueAction({ problems: [], open, today: '2026-10-22' }).action, 'close');
});
