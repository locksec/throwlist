// Asks DNS where the mail of every named domain goes, and the addresses of those mail
// servers. The answers are the proof most of the list rests on, so every domain is asked
// about in every update. Writes cache/mail.json for scripts/build.js.
//
// Set THROWLIST_DNS to a comma-separated list of resolvers to use other servers.
import { writeFileSync } from 'node:fs';
import { domainMap, loadAllowlist, loadMailServers, loadServices } from '../src/config.js';
import { today } from '../src/dates.js';
import { readSources } from '../src/load.js';
import { throwawayServers, serviceBehind } from '../src/mailservers.js';
import { candidates } from '../src/merge.js';
import { DEFAULT_SERVERS, lookupAddresses, lookupAll, lookupMail } from '../src/mx.js';
import { repoPath } from '../src/paths.js';
import { loadPsl, parentsOf } from '../src/psl.js';
import { readRelease } from '../src/publish.js';

const servers = process.env.THROWLIST_DNS ? process.env.THROWLIST_DNS.split(',') : DEFAULT_SERVERS;
const started = Date.now();
/** A name nobody would create, so only a rule for every subdomain can answer for it. */
const MADE_UP = 'throwlist-check-7f3a';
/** @param {number} n */
const fmt = n => n.toLocaleString('en-US');

const psl = loadPsl();
const previous = readRelease().domains;
const { sources, current } = readSources();
const { named } = candidates({
  sources,
  current,
  previous: new Map(previous.map(e => [e.domain, e])),
  psl,
  sites: loadServices().flatMap(s => s.own ?? []),
});
const providers = [...domainMap(loadAllowlist()).keys()];
const listing = [...new Set([...named.keys(), ...providers])];

console.log(`Asking ${servers.join(', ')} about ${fmt(listing.length)} domains`);
const mail = await lookupAll(listing, lookupMail, { servers, onProgress: n => console.log(`  ${fmt(n)} done`) });

const throwaway = new Set(loadMailServers().flatMap(s => s.servers));
const hosts = new Set(throwaway);
// A domain recognized by its server's name needs no address.
for (const answer of mail.values()) if (answer && !answer.some(h => throwaway.has(h))) for (const h of answer) hosts.add(h);
console.log(`Asking for the addresses of ${fmt(hosts.size)} mail servers`);
const addresses = await lookupAll(hosts, lookupAddresses, { servers });

/** Addresses real mail providers receive mail at: a throwaway server there is on shared hosting. */
const providerAddresses = new Set(providers.flatMap(d => mail.get(d) ?? []).flatMap(h => addresses.get(h) ?? []));

// Some owners send the mail of every subdomain to a throwaway service, and lists fill up
// with random ones. A made-up name under each parent shows which do, so the parent can be
// listed in their place when it takes no mail of its own.
const behind = throwawayServers(loadMailServers(), addresses, providerAddresses);
/** @type {Set<string>} */
const parents = new Set(previous.filter(e => e.proof === 'mail' && e.mx === false).map(e => e.domain));
for (const d of named.keys()) {
  const hosts = mail.get(d);
  if (hosts?.length && serviceBehind(behind, hosts, addresses)) for (const p of parentsOf(d, psl)) parents.add(p);
}
console.log(`Asking about every subdomain of ${fmt(parents.size)} parent domains`);
const [own, wild] = await Promise.all([
  lookupAll([...parents].filter(p => !mail.has(p)), lookupMail, { servers, concurrency: 60 }),
  lookupAll([...parents].map(p => `${MADE_UP}.${p}`), lookupMail, { servers, concurrency: 60 }),
]);
for (const [d, answer] of own) mail.set(d, answer);
/** @type {Map<string, string[]>} */
const wildcards = new Map();
for (const p of parents) {
  const hosts = wild.get(`${MADE_UP}.${p}`);
  if (hosts?.length) wildcards.set(p, hosts);
}
const newHosts = [...new Set([...own.values(), ...wildcards.values()].flatMap(hosts => hosts ?? []))].filter(h => !addresses.has(h));
for (const [h, a] of await lookupAll(newHosts, lookupAddresses, { servers })) addresses.set(h, a);

const unanswered = listing.filter(d => mail.get(d) === null).length;
writeFileSync(repoPath('cache', 'mail.json'), JSON.stringify({
  checked: today(),
  asked: listing.length,
  unanswered,
  mail: Object.fromEntries(mail),
  addresses: Object.fromEntries(addresses),
  wildcards: Object.fromEntries(wildcards),
  provider_addresses: [...providerAddresses].sort(),
}));
console.log(`${fmt(listing.length - unanswered)} answered, ${fmt(unanswered)} did not. Took ${Math.round((Date.now() - started) / 1000)}s.`);
