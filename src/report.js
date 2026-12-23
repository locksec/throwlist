import { HELD } from './merge.js';
import { hasProviderName } from './popular.js';

/**
 * @typedef {import('./merge.js').MergeResult} MergeResult
 * @typedef {import('./merge.js').Entry} Entry
 * @typedef {import('./config.js').Source} Source
 */

const SAMPLE = 25;
/** A mail server behind this many recently seen domains may belong to a service worth adding to mailservers.yml. */
const WORTH_A_LOOK = 3;

/** Names a domain might borrow from a real provider to look trustworthy. */
const PROVIDER_NAMES = /gmail|googlemail|yahoo|outlook|hotmail|icloud|proton|gmx|yandex|aol\b|zoho|fastmail|tutanota/;

/** @param {number} n */
const fmt = n => n.toLocaleString('en-US');

/** @param {string[]} list */
const sample = list =>
  list.length === 0 ? '' : list.slice(0, SAMPLE).map(d => `\`${d}\``).join(', ') + (list.length > SAMPLE ? `, and ${fmt(list.length - SAMPLE)} more` : '');

/** @template T @param {Iterable<T>} items */
function tally(items) {
  /** @type {Map<T, number>} */
  const out = new Map();
  for (const i of items) out.set(i, (out.get(i) ?? 0) + 1);
  return [...out].sort((a, b) => b[1] - a[1]);
}

/**
 * Mail servers behind several domains that are listed only because they were seen lately.
 * If a throwaway service runs one, adding it to mailservers.yml keeps its domains listed
 * after the sightings expire, and finds the ones nobody has seen.
 * @param {MergeResult} result
 * @param {Map<string, import('./mx.js').Answer>} mail
 */
export function unknownServers({ listed }, mail) {
  const seen = [...listed.values()].filter(e => e.proof === 'seen').flatMap(e => (mail.get(e.domain) ?? []).slice(0, 1));
  return tally(seen).filter(([, n]) => n >= WORTH_A_LOOK);
}

/**
 * The change report: the pull request body for a refresh, and the summary printed by
 * `npm run build`.
 * @param {object} input
 * @param {string} input.today
 * @param {MergeResult} input.result
 * @param {Source[]} input.sources
 * @param {Map<string, string>} input.failures Source id -> why it was not read this run.
 * @param {{ asked: number, unanswered: number }} input.dns
 * @param {string[]} [input.problems] What a person should look into.
 * @param {[string, number][]} [input.unknown] Mail servers that may belong to a throwaway service.
 * @param {string[]} [input.collectNotes] Lines from the service readers.
 * @returns {string}
 */
export function buildReport({ today, result, sources, failures, dns, problems = [], unknown = [], collectNotes = [] }) {
  const { listed, added, removed, held, allowlisted, relayed, redundant, rejected, counts } = result;
  const out = [];
  out.push(`# Throwlist refresh, ${today}`, '');
  out.push(`${fmt(listed.size)} domains listed: ${fmt(added.length)} added, ${fmt(removed.size)} removed.`, '');

  const proof = new Map(tally([...listed.values()].map(e => e.proof)));
  out.push('| Proof | Domains |', '| --- | ---: |');
  out.push(`| Mail goes to a throwaway service's server | ${fmt(proof.get('mail') ?? 0)} |`);
  out.push(`| Seen on a throwaway service in the last 30 days | ${fmt(proof.get('seen') ?? 0)} |`);
  out.push(`| A throwaway service's own site | ${fmt(proof.get('site') ?? 0)} |`, '');

  if (problems.length) out.push('## Needs a look', '', ...problems.map(p => `- ${p}`), '');

  const waiting = [...held].filter(([, why]) => why === 'popular' || why === 'provider name');
  if (waiting.length) {
    out.push('## Waiting for a person', '', 'These have proof but may be real sites. Add one to allowlist.yml if it is real. If it is a throwaway service, add it to services.yml.', '');
    out.push(...waiting.map(([d, why]) => `- \`${d}\`: ${HELD[why]}`), '');
  }

  out.push('## Lists', '', '| List | Domains read | Status |', '| --- | ---: | --- |');
  for (const s of sources) {
    out.push(`| ${s.id} | ${counts.has(s.id) ? fmt(/** @type {number} */ (counts.get(s.id))) : '-'} | ${failures.has(s.id) ? `not read: ${failures.get(s.id)}` : 'read'} |`);
  }
  out.push('', `Mail servers checked for ${fmt(dns.asked)} domains; ${fmt(dns.unanswered)} did not answer.`, '');

  if (collectNotes.length) out.push('## Watched services', '', ...collectNotes.map(n => `- ${n}`), '');

  out.push(`## Added (${fmt(added.length)})`, '');
  if (added.length) {
    const entries = added.map(d => /** @type {Entry} */ (listed.get(d)));
    const services = tally(entries.flatMap(e => (e.mail_service ? [e.mail_service] : [])));
    if (services.length) out.push(`By mail service: ${services.slice(0, 15).map(([s, n]) => `${s} ${fmt(n)}`).join(', ')}${services.length > 15 ? `, and ${services.length - 15} more services` : ''}.`, '');
    out.push(sample(added), '');
  }

  out.push(`## Removed (${fmt(removed.size)})`, '');
  /** @type {Map<string, string[]>} */
  const reasons = new Map();
  for (const [d, why] of removed) reasons.set(why, [...(reasons.get(why) ?? []), d]);
  for (const [why, list] of reasons) out.push(`- ${why}: ${fmt(list.length)}. ${sample(list)}`);
  if (removed.size) out.push('');

  const lookalikes = added.filter(d => PROVIDER_NAMES.test(d) && !hasProviderName(d));
  if (lookalikes.length) out.push('## Borrowed names', '', "New domains that borrow a real provider's name. These are usually throwaway lookalikes; check none is the provider itself.", '', sample(lookalikes), '');

  if (unknown.length) {
    out.push('## Mail servers to look at', '', 'Several recently seen domains share each of these. If a throwaway service runs one, add it to mailservers.yml.', '');
    out.push(...unknown.map(([h, n]) => `- \`${h}\`: ${fmt(n)}`), '');
  }

  out.push('## Kept off the list', '');
  for (const [why, n] of tally(held.values())) out.push(`- ${HELD[why]}: ${fmt(n)}.`);
  out.push(`- allowlisted though a list names them: ${fmt(allowlisted.size)}. ${sample([...allowlisted].map(([d, p]) => `${d} (${p})`))}`);
  out.push(`- relay services, published in relays.txt instead: ${fmt(relayed.size)}. ${sample([...relayed].map(([d, s]) => `${d} (${s})`))}`);
  out.push(`- subdomains of a listed domain: ${fmt(redundant.length)}.`);
  out.push(`- rejected entries: ${tally(rejected.values()).map(([why, n]) => `${fmt(n)} ${why}`).join(', ') || 'none'}.`, '');
  return out.join('\n');
}
