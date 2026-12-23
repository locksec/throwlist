import { daysBetween } from './dates.js';

/**
 * What the update has to remember to notice a silent failure: a source that stopped
 * changing, a crawl that vanished from the aggregator, a reader that never succeeds. Each
 * looks like a quiet week in any single run. Published as data/health.json.
 *
 * @typedef {{ read: string, changed: string, count: number, fingerprint: string }} SourceHealth
 * @typedef {{ count: number, seen: string }} CrawlHealth
 * @typedef {{ sources: Record<string, SourceHealth>, crawls: Record<string, CrawlHealth> }} Health
 */

/** A source is read weekly, so more than this many days means it failed twice in a row. */
const UNREAD_DAYS = 13;
/** A crawl this small can come and go. */
const SMALL_CRAWL = 5;
/** After this long a vanished crawl is not coming back, and nobody here can mend it. */
const FORGET_CRAWL_DAYS = 60;
/** Share of the DNS questions that may go unanswered before the answers mean nothing. */
export const MOST_UNANSWERED = 0.02;

/**
 * @param {Health} previous
 * @param {{ today: string, sources: Map<string, { count: number, fingerprint: string }>, crawls: Map<string, number> }} run
 * @returns {Health}
 */
export function updateHealth(previous, { today, sources, crawls }) {
  /** @type {Health} */
  const next = { sources: { ...previous.sources }, crawls: { ...previous.crawls } };
  for (const [id, { count, fingerprint }] of sources) {
    const before = previous.sources[id];
    next.sources[id] = { read: today, changed: before?.fingerprint === fingerprint ? before.changed : today, count, fingerprint };
  }
  for (const [name, count] of crawls) next.crawls[name] = { count, seen: today };
  for (const [name, c] of Object.entries(next.crawls)) if (daysBetween(c.seen, today) > FORGET_CRAWL_DAYS) delete next.crawls[name];
  return {
    sources: Object.fromEntries(Object.entries(next.sources).sort(([a], [b]) => (a < b ? -1 : 1))),
    crawls: Object.fromEntries(Object.entries(next.crawls).sort(([a], [b]) => (a < b ? -1 : 1))),
  };
}

/**
 * What a person should know about, though the update itself is sound: every listed domain
 * still has proof, but new ones may be missed.
 * @param {object} input
 * @param {Health} input.health
 * @param {string} input.today
 * @param {import('./config.js').Source[]} input.sources
 * @param {Map<string, string>} input.failures Source id -> why it was not read this run.
 * @param {import('./config.js').Service[]} input.services
 * @param {string[]} input.lostServers Servers in mailservers.yml that no longer have an address.
 * @param {string[]} input.sharedServers Servers whose address a real mail provider now uses.
 * @returns {string[]}
 */
export function healthProblems({ health, today, sources, failures, services, lostServers, sharedServers }) {
  const out = [];
  for (const s of sources) {
    if (s.format === 'observations') continue;
    const h = health.sources[s.id];
    if (!h) {
      out.push(`${s.id} has never been read: ${failures.get(s.id) ?? 'unknown reason'}.`);
      continue;
    }
    const unread = daysBetween(h.read, today);
    if (unread > UNREAD_DAYS) out.push(`${s.id} was last read on ${h.read}: ${failures.get(s.id) ?? 'unknown reason'}.`);
    else if (s.changes_within && daysBetween(h.changed, today) > s.changes_within) out.push(`${s.id} has not changed since ${h.changed}. It normally changes within ${s.changes_within} days, so it may have stopped.`);
  }
  for (const [name, c] of Object.entries(health.crawls)) {
    const gone = daysBetween(c.seen, today);
    if (c.count >= SMALL_CRAWL && gone > UNREAD_DAYS) out.push(`The aggregator's ${name} crawl has found nothing since ${c.seen}. It had ${c.count} domains.`);
  }
  for (const s of services) {
    if (s.read === 'manual' || s.status === 'dead') continue;
    if (daysBetween(String(s.checked), today) > UNREAD_DAYS) out.push(`The reader for ${s.id} last worked on ${s.checked}. Mend it, or set it to read: manual in services.yml.`);
  }
  if (lostServers.length) out.push(`${lostServers.length} server${lostServers.length === 1 ? '' : 's'} in mailservers.yml no longer ${lostServers.length === 1 ? 'has' : 'have'} an address: ${lostServers.join(', ')}. The service may have moved its mail.`);
  if (sharedServers.length) out.push(`These servers in mailservers.yml share an address with a real mail provider, so only their names count: ${sharedServers.join(', ')}.`);
  return out;
}
