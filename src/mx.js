import { Resolver } from 'node:dns/promises';

/** Public resolvers by default, so a local filtering resolver cannot hide a domain's mail servers. */
export const DEFAULT_SERVERS = ['1.1.1.1', '8.8.8.8', '9.9.9.9'];

/**
 * What DNS said: the names or addresses found, an empty list when there are none, or null
 * when DNS did not answer, which says nothing either way.
 * @typedef {string[] | null} Answer
 */

/** @param {unknown} err */
const nothingThere = err => ['ENODATA', 'ENOTFOUND'].includes(/** @type {{ code?: string }} */ (err).code ?? '');

/**
 * A domain's mail servers, most preferred first. A "null MX" (RFC 7505) counts as none.
 * @param {Pick<Resolver, 'resolveMx'>} resolver
 * @param {string} domain
 * @returns {Promise<Answer>}
 */
export async function lookupMail(resolver, domain) {
  try {
    const records = (await resolver.resolveMx(domain)).sort((a, b) => a.priority - b.priority);
    return [...new Set(records.map(r => r.exchange.toLowerCase().replace(/\.$/, '')).filter(Boolean))];
  } catch (err) {
    return nothingThere(err) ? [] : null;
  }
}

/**
 * A mail server's IPv4 addresses.
 * @param {Pick<Resolver, 'resolve4'>} resolver
 * @param {string} host
 * @returns {Promise<Answer>}
 */
export async function lookupAddresses(resolver, host) {
  try {
    return (await resolver.resolve4(host)).sort();
  } catch (err) {
    return nothingThere(err) ? [] : null;
  }
}

/**
 * Asks about many names with a fixed number in flight, sharing them between the resolvers,
 * and asks once more about any that went unanswered.
 * @param {Iterable<string>} names
 * @param {(resolver: Resolver, name: string) => Promise<Answer>} lookup
 * @param {{ servers?: string[], concurrency?: number, onProgress?: (done: number) => void }} [options]
 * @returns {Promise<Map<string, Answer>>}
 */
export async function lookupAll(names, lookup, { servers = DEFAULT_SERVERS, concurrency = 120, onProgress } = {}) {
  // Each resolver starts with a different server, so no single one is asked everything.
  const resolvers = servers.map((_, i) => {
    const r = new Resolver({ timeout: 3000, tries: 2 });
    r.setServers([...servers.slice(i), ...servers.slice(0, i)]);
    return r;
  });
  /** @type {Map<string, Answer>} */
  const results = new Map();
  let done = 0;
  /** @param {string[]} list @param {number} inFlight */
  const pass = async (list, inFlight) => {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(inFlight, list.length) }, async () => {
      while (next < list.length) {
        const i = next++;
        results.set(list[i], await lookup(resolvers[i % resolvers.length], list[i]));
        if (++done % 10_000 === 0) onProgress?.(done);
      }
    }));
  };
  const all = [...new Set(names)];
  await pass(all, concurrency);
  const unanswered = all.filter(n => results.get(n) === null);
  // When nearly everything failed, asking again only makes a dead network slower to report.
  if (unanswered.length && unanswered.length < all.length / 2) await pass(unanswered, Math.ceil(concurrency / 4));
  return results;
}
