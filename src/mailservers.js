/**
 * The mail servers throwaway services run, from mailservers.yml. A domain whose mail goes to
 * one of them is throwaway today, whoever listed it: only the domain's owner can point its
 * mail there. When the domain changes hands its mail moves, and the proof goes with it.
 *
 * Many services give each domain a mail server name of its own (`mail.<domain>`) on one
 * machine, so a server is also recognized by its address.
 *
 * @typedef {import('./config.js').MailServerEntry} MailServerEntry
 * @typedef {import('./mx.js').Answer} Answer
 * @typedef {object} ThrowawayServers
 * @property {Map<string, string>} names Server name -> service.
 * @property {Map<string, string>} addresses Address -> service.
 * @property {string[]} shared Servers whose address a real mail provider uses too, so only their name counts.
 */

/**
 * @param {MailServerEntry[]} entries
 * @param {Map<string, Answer>} [addresses] Server name -> its addresses today.
 * @param {Set<string>} [providers] Addresses real mail providers receive mail at.
 * @returns {ThrowawayServers}
 */
export function throwawayServers(entries, addresses = new Map(), providers = new Set()) {
  /** @type {ThrowawayServers} */
  const out = { names: new Map(), addresses: new Map(), shared: [] };
  for (const { service, servers, by_address = true } of entries) {
    for (const host of servers) {
      out.names.set(host, service);
      if (!by_address) continue;
      const found = addresses.get(host) ?? [];
      if (found.some(a => providers.has(a) || !isPublic(a))) {
        out.shared.push(host);
        continue;
      }
      for (const a of found) out.addresses.set(a, service);
    }
  }
  return out;
}

/** An address like 127.0.0.1 or 0.0.0.0 belongs to nobody: parked domains point there. @param {string} address */
const isPublic = address => !/^(0|10|127|169\.254|172\.(1[6-9]|2\d|3[01])|192\.168|2(2[4-9]|[3-5]\d))\./.test(address);

/**
 * The throwaway service that receives a domain's mail, or null.
 * @param {ThrowawayServers} servers
 * @param {string[]} hosts The domain's mail servers.
 * @param {Map<string, Answer>} [addresses] Mail server -> its addresses.
 * @returns {string | null}
 */
export function serviceBehind(servers, hosts, addresses = new Map()) {
  for (const h of hosts) {
    const service = servers.names.get(h);
    if (service) return service;
  }
  for (const h of hosts) for (const a of addresses.get(h) ?? []) {
    const service = servers.addresses.get(a);
    if (service) return service;
  }
  return null;
}
