import assert from 'node:assert/strict';
import { test } from 'node:test';
import { throwawayServers } from '../src/mailservers.js';
import { merge, SEEN_DAYS } from '../src/merge.js';
import { parsePsl } from '../src/psl.js';

/** @typedef {import('../src/config.js').Source} Source */
/** @typedef {import('../src/merge.js').Entry} Entry */

const psl = parsePsl('com\nnet\norg\nco.uk\nuk\ncloudns.cc\ncc\n');
const TODAY = '2026-10-08';
const servers = throwawayServers([{ service: 'YOPmail', servers: ['smtp.yopmail.com'] }], new Map([['smtp.yopmail.com', ['192.0.2.9']]]));

/** @type {Source[]} */
const sources = [
  { id: 'curated', name: '', home: '', format: 'lines', license: '', observed: false },
  { id: 'big', name: '', home: '', format: 'lines', license: '', observed: false },
  { id: 'watcher', name: '', home: '', format: 'fakefilter', license: '', observed: true },
  { id: 'crawls', name: '', home: '', format: 'source-map', license: '', observed: true },
];

/** Mail answers, by domain. `throwaway` and `own` are the two that matter most. */
const throwaway = ['smtp.yopmail.com'];
const own = ['mail.somewhere.example'];

/**
 * @param {Record<string, (string | [string, import('../src/parse.js').Seen])[]>} data
 * @param {Record<string, string[] | null>} [mail] Unnamed domains have mail somewhere of their own.
 * @param {Partial<import('../src/merge.js').MergeInput>} [extra]
 */
function run(data, mail = {}, extra = {}) {
  const current = new Map(Object.entries(data).map(([id, list]) => [id, new Map(list.map(d => (typeof d === 'string' ? [d, {}] : d)))]));
  const answers = new Map(Object.entries(mail));
  const named = [...Object.values(data).flat().map(d => (typeof d === 'string' ? d : d[0]).toLowerCase()), ...(extra.previous?.keys() ?? []), ...(extra.sites ?? [])];
  for (const d of named) if (!answers.has(d)) answers.set(d, own);
  return merge({ sources, current, previous: new Map(), allowlist: new Map(), relays: new Map(), psl, today: TODAY, mail: answers, servers, ...extra });
}

/** @param {Partial<Entry> & { domain: string }} e @returns {Map<string, Entry>} */
const before = e => new Map([[e.domain, { proof: 'mail', mail_service: 'YOPmail', sources: ['curated'], services: [], first_seen: '2026-01-01', last_seen: null, mx: true, ...e }]]);

test('no list can put a domain on the list by itself', () => {
  const r = run({ curated: ['real-shop.com'], big: ['real-shop.com'] });
  assert.equal(r.listed.size, 0);
  assert.equal(r.held.get('real-shop.com'), 'no proof');
});

test('mail that goes to a throwaway server is proof, whichever list named the domain', () => {
  const r = run({ big: ['Throw.com'] }, { 'throw.com': throwaway });
  assert.deepEqual(r.listed.get('throw.com'), { domain: 'throw.com', proof: 'mail', mail_service: 'YOPmail', sources: ['big'], services: [], first_seen: TODAY, last_seen: null, mx: true });
});

test("a server of its own name at a throwaway service's address is that service's", () => {
  const addresses = new Map([['mail.throw.com', ['192.0.2.9']], ['mail.other.com', ['192.0.2.1']]]);
  const r = run({ big: ['throw.com', 'other.com'] }, { 'throw.com': ['mail.throw.com'], 'other.com': ['mail.other.com'] }, { addresses });
  assert.deepEqual([...r.listed.keys()], ['throw.com']);
});

test('a recent sighting is proof and an old one is not', () => {
  const r = run({ watcher: [['fresh.com', { last: '2026-10-01' }], ['stale.com', { last: '2026-08-01' }]] });
  assert.equal(SEEN_DAYS, 30);
  assert.equal(r.listed.get('fresh.com')?.proof, 'seen');
  assert.equal(r.listed.get('fresh.com')?.mail_service, null);
  assert.equal(r.held.get('stale.com'), 'no proof');
});

test('a watching source without dates is as fresh as its last change', () => {
  const current = { crawls: ['crawled.com'] };
  assert.equal(run(current, {}, { undated: new Map([['crawls', '2026-10-05']]) }).listed.get('crawled.com')?.last_seen, '2026-10-05');
  assert.equal(run(current, {}, { undated: new Map([['crawls', '2026-08-01']]) }).listed.size, 0, 'a frozen source proves nothing');
  assert.equal(run(current).listed.size, 0, 'nor does one whose last change is unknown');
});

test('a domain that changed hands leaves the list when its mail moves', () => {
  const r = run({ curated: ['sold.com'], big: ['sold.com'] }, { 'sold.com': ['aspmx.l.google.com'] }, { previous: before({ domain: 'sold.com' }) });
  assert.equal(r.listed.size, 0);
  assert.match(r.removed.get('sold.com') ?? '', /nothing shows a throwaway service uses it today/);
});

test('a domain without mail servers is not listed on the word of a list', () => {
  const r = run({ curated: ['dead.com'] }, { 'dead.com': [] });
  assert.equal(r.held.get('dead.com'), 'no mail');
});

test('when DNS does not answer, a listed domain keeps its proof and a new one waits', () => {
  const r = run({ curated: ['known.com', 'new.com'] }, { 'known.com': null, 'new.com': null }, { previous: before({ domain: 'known.com' }) });
  assert.deepEqual([...r.listed.keys()], ['known.com']);
  assert.equal(r.listed.get('known.com')?.mx, true);
  assert.equal(r.held.get('new.com'), 'no answer');
});

test("a service's own site is listed on a person's word", () => {
  const r = run({}, {}, { sites: new Set(['temp-site.com']) });
  assert.equal(r.listed.get('temp-site.com')?.proof, 'site');
});

test('a popular site waits for a person unless it is a known service', () => {
  const ranks = new Map([['big-site.com', 900], ['kuku.com', 901]]);
  const mail = { 'big-site.com': throwaway, 'kuku.com': throwaway };
  const r = run({ big: ['big-site.com', 'kuku.com'] }, mail, { ranks, services: new Set(['m.kuku.com']) });
  assert.deepEqual([...r.listed.keys()], ['kuku.com']);
  assert.equal(r.held.get('big-site.com'), 'popular');
});

test("a mail provider's own name waits for a person", () => {
  const r = run({ watcher: [['yahoo.co.uk', { last: TODAY }], ['2002gmail.com', { last: TODAY }]] });
  assert.deepEqual([...r.listed.keys()], ['2002gmail.com']);
  assert.equal(r.held.get('yahoo.co.uk'), 'provider name');
});

test('lending out a subdomain does not make the whole domain throwaway', () => {
  const r = run({ watcher: [['tartine.com', { last: TODAY }]], big: ['yop.tartine.com'] }, { 'yop.tartine.com': throwaway });
  assert.deepEqual([...r.listed.keys()], ['yop.tartine.com']);
  assert.equal(r.held.get('tartine.com'), 'subdomain only');
});

test('a parent stands in for its random subdomains when it takes no mail itself', () => {
  const wildcards = new Map([['farm.com', throwaway], ['shop.com', throwaway]]);
  const mail = { 'a1.farm.com': throwaway, 'b2.farm.com': throwaway, 'farm.com': [], 'c3.shop.com': throwaway, 'shop.com': own };
  const r = run({ big: ['a1.farm.com', 'b2.farm.com'], curated: ['c3.shop.com'] }, mail, { wildcards });
  assert.deepEqual([...r.listed.keys()], ['c3.shop.com', 'farm.com'], 'shop.com has mail of its own, so only its subdomain is listed');
  assert.deepEqual(r.listed.get('farm.com')?.sources, ['big']);
  assert.equal(r.listed.get('farm.com')?.mx, false);
});

test('a shared suffix is never listed, even when all its subdomains go to a throwaway server', () => {
  const r = run({ big: ['abc.cloudns.cc'] }, { 'abc.cloudns.cc': throwaway, 'cloudns.cc': [] }, { wildcards: new Map([['cloudns.cc', throwaway]]) });
  assert.deepEqual([...r.listed.keys()], ['abc.cloudns.cc']);
});

test('the allowlist wins over every proof, for the domain and its subdomains', () => {
  const allowlist = new Map([['gmail.com', 'Gmail']]);
  const r = run({ curated: ['gmail.com', 'x.gmail.com'], watcher: [['gmail.com', { last: TODAY }]] }, { 'gmail.com': throwaway, 'x.gmail.com': throwaway }, { allowlist });
  assert.equal(r.listed.size, 0);
  assert.deepEqual([...r.allowlisted.keys()].sort(), ['gmail.com', 'x.gmail.com']);
});

test('relay services are kept off the list', () => {
  const relays = new Map([['duck.com', 'DuckDuckGo Email Protection']]);
  const r = run({ watcher: [['duck.com', { last: TODAY }], ['sub.duck.com', { last: TODAY }]] }, {}, { relays });
  assert.equal(r.listed.size, 0);
  assert.deepEqual([...r.relayed.keys()].sort(), ['duck.com', 'sub.duck.com']);
});

test('public suffixes and unknown top-level domains are rejected', () => {
  const r = run({ curated: ['co.uk', 'cloudns.cc', 'thing.notatld', 'not a domain'] });
  assert.equal(r.rejected.get('co.uk'), 'a public suffix');
  assert.equal(r.rejected.get('cloudns.cc'), 'a public suffix');
  assert.equal(r.rejected.get('thing.notatld'), 'unknown top-level domain');
  assert.equal(r.rejected.get('not a domain'), 'not a valid domain');
});

test('a subdomain of a listed domain is dropped as redundant', () => {
  const r = run({ curated: ['anonbox.net', 'x1.anonbox.net'] }, { 'anonbox.net': throwaway, 'x1.anonbox.net': throwaway });
  assert.deepEqual([...r.listed.keys()], ['anonbox.net']);
  assert.deepEqual(r.redundant, ['x1.anonbox.net']);
});

test('a domain every list dropped stays while its mail still goes to a throwaway server', () => {
  const r = run({ curated: [] }, { 'old.com': throwaway }, { previous: before({ domain: 'old.com' }) });
  assert.equal(r.listed.get('old.com')?.first_seen, '2026-01-01');
  assert.deepEqual(r.listed.get('old.com')?.sources, []);
});

test('a list that could not be read is still credited with what it named', () => {
  const r = run({ big: ['kept.com'] }, { 'kept.com': throwaway }, { previous: before({ domain: 'kept.com', sources: ['curated'] }) });
  assert.deepEqual(r.listed.get('kept.com')?.sources, ['big', 'curated']);
});

test('a domain newly allowlisted is reported as removed with the provider', () => {
  const r = run({ curated: ['real.com'] }, {}, { previous: before({ domain: 'real.com' }), allowlist: new Map([['real.com', 'Real Mail']]) });
  assert.equal(r.removed.get('real.com'), 'allowlisted (Real Mail)');
});

test('dates: first seen is the earliest any source gives, last seen comes from watching sources only', () => {
  const r = run({ curated: [['a.com', { first: '2025-05-01', last: '2026-10-07' }]], watcher: [['b.com', { first: '2030-01-01', last: '2026-10-01' }]] }, { 'a.com': throwaway });
  assert.equal(r.listed.get('a.com')?.first_seen, '2025-05-01');
  assert.equal(r.listed.get('a.com')?.last_seen, null);
  assert.equal(r.listed.get('b.com')?.first_seen, TODAY, 'a date in the future is a mistake');
  assert.equal(r.listed.get('b.com')?.last_seen, '2026-10-01');
  assert.equal(run({ watcher: [['c.com', { last: '2031-01-01' }]] }).listed.size, 0, 'and proves nothing');
});

test('added and removed are reported against the last release', () => {
  const r = run({ curated: ['new.com', 'gone.com'] }, { 'new.com': throwaway }, { previous: before({ domain: 'gone.com' }) });
  assert.deepEqual(r.added, ['new.com']);
  assert.deepEqual([...r.removed.keys()], ['gone.com']);
});
