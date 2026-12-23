import { daysBetween, maxDate, minDate } from './dates.js';
import { compareDomains, findSelfOrParent, normalize, selfAndParents } from './domain.js';
import { serviceBehind } from './mailservers.js';
import { hasProviderName } from './popular.js';

/**
 * How long a sighting counts. Throwaway domains expire and are bought by businesses and
 * people, so an old sighting says what a domain was, not what it is.
 */
export const SEEN_DAYS = 30;

/**
 * @typedef {import('./config.js').Source} Source
 * @typedef {import('./parse.js').Seen} Seen
 * @typedef {import('./parse.js').SourceData} SourceData
 * @typedef {import('./psl.js').Psl} Psl
 * @typedef {import('./mx.js').Answer} Answer
 */

/**
 * Why a domain is on the list:
 * - `mail`: its mail goes to a server a throwaway service runs (mailservers.yml).
 * - `seen`: a throwaway service was seen handing it out in the last 30 days.
 * - `site`: it is a throwaway service's own site, reviewed by hand (`list: true` in services.yml).
 * @typedef {'mail' | 'seen' | 'site'} Proof
 */

/**
 * A listed domain as published in domains.json.
 * @typedef {object} Entry
 * @property {string} domain
 * @property {Proof} proof
 * @property {string | null} mail_service The throwaway service that receives its mail, when that is known.
 * @property {string[]} sources Ids from sources.yml that name it.
 * @property {string[]} services Services Throwlist itself saw it on.
 * @property {string} first_seen Earliest date any source gives, or the day Throwlist first listed it.
 * @property {string | null} last_seen Latest date it was seen on a throwaway service; null when never.
 * @property {boolean | null} mx Whether it had mail servers at the last check; null when DNS never answered.
 */

/**
 * @typedef {object} MergeInput
 * @property {Source[]} sources
 * @property {Map<string, SourceData>} current Data read this run, by source id. A source missing here failed to load.
 * @property {Map<string, string>} [undated] Source id -> the day a watching source that gives no dates last changed.
 * @property {Map<string, Entry>} previous The last release's entries.
 * @property {Map<string, string>} allowlist Domain -> provider.
 * @property {Map<string, string>} relays Domain -> relay service.
 * @property {Psl} psl
 * @property {string} today ISO date.
 * @property {Map<string, Answer>} mail Domain -> its mail servers.
 * @property {Map<string, Answer>} [addresses] Mail server -> its addresses.
 * @property {Map<string, string[]>} [wildcards] Parent domain -> the mail servers of any subdomain, even one never created.
 * @property {import('./mailservers.js').ThrowawayServers} servers
 * @property {Set<string>} [sites] Services' own domains to list.
 * @property {Set<string>} [services] Every watched service's host. One may be a popular site.
 * @property {Map<string, number>} [ranks] Popular domains and their rank.
 */

/**
 * Why a named domain is not listed.
 * - `no proof`: it has mail, but nothing shows a throwaway service uses it today.
 * - `no mail`: it has no mail servers, so nobody can receive a sign-up mail there.
 * - `no answer`: DNS did not answer and it was not listed before.
 * - `popular`, `provider name`: it has proof, but a person must look first.
 * - `subdomain only`: only a subdomain goes to a throwaway server; its own mail goes elsewhere.
 * @typedef {'no proof' | 'no mail' | 'no answer' | 'popular' | 'provider name' | 'subdomain only'} HeldReason
 */

/**
 * @typedef {object} MergeResult
 * @property {Map<string, Entry>} listed
 * @property {Map<string, string>} removed Domain -> why it left the list.
 * @property {string[]} added
 * @property {Map<string, HeldReason>} held Domains a source names that are not listed.
 * @property {Map<string, string>} allowlisted Domain -> provider, for domains a source named.
 * @property {Map<string, string>} relayed Domain -> relay service, for domains a source named.
 * @property {string[]} redundant Domains dropped because a parent is listed.
 * @property {Map<string, string>} rejected Raw entry -> reason.
 * @property {Map<string, number>} counts Valid domains read from each source.
 */

/**
 * Every valid domain the sources name, plus everything listed last time, so a domain is
 * judged on its proof whether or not a list still carries it.
 * @param {Pick<MergeInput, 'sources' | 'current' | 'previous' | 'psl'> & { sites?: Iterable<string> }} input
 */
export function candidates({ sources, current, previous, psl, sites = [] }) {
  /** @type {Map<string, Map<string, Seen>>} Domain -> source id -> what it says. */
  const named = new Map();
  /** @type {Map<string, string>} */
  const rejected = new Map();
  /** @type {Map<string, number>} */
  const counts = new Map();
  for (const source of sources) {
    const data = current.get(source.id);
    if (!data) continue;
    let valid = 0;
    for (const [raw, seen] of data) {
      const d = normalize(raw);
      const why = !d ? 'not a valid domain' : !psl.knownTld(d) ? 'unknown top-level domain' : psl.isSuffix(d) ? 'a public suffix' : null;
      if (!d || why) {
        rejected.set(raw, /** @type {string} */ (why));
        continue;
      }
      valid++;
      const by = named.get(d) ?? new Map();
      const prior = by.get(source.id);
      named.set(d, by.set(source.id, prior ? combine(prior, seen) : seen));
    }
    counts.set(source.id, valid);
  }
  for (const d of [...previous.keys(), ...sites]) if (!named.has(d) && !psl.isSuffix(d)) named.set(d, new Map());
  return { named, rejected, counts };
}

/**
 * Combines every source into the published list. The sources only say which domains to look
 * at; a domain is listed on proof that it is throwaway today.
 * @param {MergeInput} input
 * @returns {MergeResult}
 */
export function merge({ sources, current, undated = new Map(), previous, allowlist, relays, psl, today, mail, addresses, wildcards = new Map(), servers, sites = new Set(), services = new Set(), ranks = new Map() }) {
  const watching = new Set(sources.filter(s => s.observed).map(s => s.id));
  /** A list that could not be read this run is still credited with what it named last time. */
  const unread = new Set(sources.filter(s => !current.has(s.id)).map(s => s.id));
  const { named, rejected, counts } = candidates({ sources, current, previous, psl, sites });
  for (const p of wildcards.keys()) if (!named.has(p) && !psl.isSuffix(p)) named.set(p, new Map());

  /** @type {Map<string, string>} */
  const allowlisted = new Map();
  /** @type {Map<string, string>} */
  const relayed = new Map();
  /** @type {Map<string, Entry>} */
  const listed = new Map();
  /** @type {Map<string, HeldReason>} */
  const held = new Map();
  /** Services whose own site or a name above it is popular, such as kuku.lu for m.kuku.lu. */
  const known = new Set([...services].flatMap(s => selfAndParents(s)));

  for (const [d, by] of named) {
    const relay = findSelfOrParent(d, relays);
    if (relay) {
      relayed.set(d, /** @type {string} */ (relays.get(relay)));
      continue;
    }
    const allowed = findSelfOrParent(d, allowlist);
    if (allowed) {
      allowlisted.set(d, /** @type {string} */ (allowlist.get(allowed)));
      continue;
    }
    const prev = previous.get(d);
    const entry = toEntry(d, by, prev, { watching, undated, today, unread });
    const hosts = mail.get(d) ?? null;
    // Without an answer, a domain listed on its mail servers keeps that proof until the next run.
    // A domain with no mail of its own is throwaway when all its subdomains are.
    const effective = hosts?.length === 0 ? wildcards.get(d) ?? hosts : hosts;
    entry.mail_service = effective ? serviceBehind(servers, effective, addresses) : prev?.mail_service ?? null;
    entry.mx = hosts ? hosts.length > 0 : prev?.mx ?? null;

    const seen = entry.last_seen !== null && daysBetween(entry.last_seen, today) <= SEEN_DAYS;
    /** @type {Proof | null} */
    const proof = entry.mail_service ? 'mail' : seen ? 'seen' : sites.has(d) ? 'site' : null;
    if (!proof) {
      held.set(d, hosts === null ? 'no answer' : hosts.length ? 'no proof' : 'no mail');
      continue;
    }
    if (hasProviderName(d)) held.set(d, 'provider name');
    else if (ranks.has(d) && !known.has(d)) held.set(d, 'popular');
    else listed.set(d, { ...entry, proof });
  }

  // YOPmail and others lend out a subdomain of somebody's own domain, and some lists record
  // the whole domain. Its owner's mail goes elsewhere, so only the subdomain is throwaway.
  const lent = new Set();
  for (const [d, e] of listed) if (e.proof === 'mail') for (const p of selfAndParents(d).slice(1)) lent.add(p);
  for (const [d, e] of [...listed]) {
    if (e.proof === 'seen' && e.mx && lent.has(d)) {
      listed.delete(d);
      held.set(d, 'subdomain only');
    }
  }

  // A subdomain adds nothing when its parent is listed: sites match parents anyway.
  const redundant = [];
  for (const [d, e] of [...listed]) {
    const parent = selfAndParents(d).slice(1).filter(p => listed.has(p)).pop();
    if (!parent) continue;
    listed.delete(d);
    redundant.push(d);
    // A parent no list names is there because of its subdomains, so it carries their sources.
    const p = /** @type {Entry} */ (listed.get(parent));
    if (!named.get(parent)?.size) p.sources = [...new Set([...p.sources, ...e.sources])].sort();
  }

  /** @type {Map<string, string>} */
  const removed = new Map();
  const redundantSet = new Set(redundant);
  for (const d of previous.keys()) {
    if (listed.has(d)) continue;
    if (allowlisted.has(d)) removed.set(d, `allowlisted (${allowlisted.get(d)})`);
    else if (relayed.has(d)) removed.set(d, `relay service (${relayed.get(d)})`);
    else if (redundantSet.has(d)) removed.set(d, 'a parent domain is now listed');
    else if (held.has(d)) removed.set(d, HELD[/** @type {HeldReason} */ (held.get(d))]);
    else removed.set(d, 'now a public suffix');
  }

  return {
    listed: new Map([...listed].sort(([a], [b]) => compareDomains(a, b))),
    removed,
    added: [...listed.keys()].filter(d => !previous.has(d)).sort(compareDomains),
    held,
    allowlisted,
    relayed,
    redundant: redundant.sort(compareDomains),
    rejected,
    counts,
  };
}

/** The held reasons in words, for the report. @type {Record<HeldReason, string>} */
export const HELD = {
  'no proof': 'has mail, but nothing shows a throwaway service uses it today',
  'no mail': 'has no mail servers',
  'no answer': 'DNS did not answer',
  popular: 'a popular site; a person must look first',
  'provider name': "a mail provider's own name; a person must look first",
  'subdomain only': 'only its subdomain is throwaway',
};

/**
 * @param {Seen} a
 * @param {Seen} b
 * @returns {Seen}
 */
const combine = (a, b) => ({
  first: minDate(a.first, b.first) ?? undefined,
  last: maxDate(a.last, b.last) ?? undefined,
  services: [...new Set([...(a.services ?? []), ...(b.services ?? [])])].sort(),
});

/**
 * @param {string} domain
 * @param {Map<string, Seen>} by
 * @param {Entry | undefined} prev
 * @param {{ watching: Set<string>, undated: Map<string, string>, today: string, unread: Set<string> }} context
 * @returns {Omit<Entry, 'proof'>}
 */
function toEntry(domain, by, prev, { watching, undated, today, unread }) {
  let first = prev?.first_seen ?? today;
  let last = prev?.last_seen ?? null;
  /** @type {Set<string>} */
  const services = new Set();
  for (const [id, seen] of by) {
    if (seen.first && seen.first <= today) first = /** @type {string} */ (minDate(first, seen.first));
    if (watching.has(id)) {
      // A source without dates is only as fresh as its last change. A date in the future is a mistake.
      const day = seen.last ?? undated.get(id);
      if (day && day <= today) last = maxDate(last, day) ?? null;
    }
    for (const s of seen.services ?? []) services.add(s);
  }
  const sources = [...by.keys(), ...(prev?.sources ?? []).filter(id => unread.has(id))].sort();
  return { domain, mail_service: null, sources, services: [...services].sort(), first_seen: first, last_seen: last, mx: null };
}
