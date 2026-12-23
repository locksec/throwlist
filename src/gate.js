import { hasProviderName, POPULAR } from './popular.js';
import { MOST_UNANSWERED } from './health.js';

/**
 * An update that changes more of the list than this waits for a maintainer. Shares, so the
 * limits stay right as the list grows, with a floor for a usual week on a short list.
 */
export const MOST_ADDED = { share: 0.12, floor: 1500 };
export const MOST_REMOVED = { share: 0.06, floor: 500 };

/** @param {{ share: number, floor: number }} limit @param {number} size */
export const most = (limit, size) => Math.max(limit.floor, Math.round(limit.share * size));

/** Lists every throwaway check should know, and names it must never refuse. */
export const ALWAYS_LISTED = ['mailinator.com', 'yopmail.com', 'guerrillamail.com', 'temp-mail.org', '10minutemail.com', 'generator.email'];

/**
 * Why an update should wait for a maintainer instead of publishing by itself; empty when it needn't.
 * @param {object} input
 * @param {Iterable<string>} input.before The published list.
 * @param {Iterable<string>} input.after The list the update would publish.
 * @param {Map<string, number>} input.ranks Popular domains and their rank.
 * @param {Set<string>} [input.services] Watched services' hosts, which may be popular.
 * @param {{ asked: number, unanswered: number, checked: string } | null} input.dns How the mail server check went.
 * @param {string} input.today
 * @param {{ read: number, total: number }} input.sources How many lists were read this run.
 * @returns {string[]}
 */
export function holdReasons({ before, after, ranks, services = new Set(), dns, today, sources }) {
  const old = new Set(before);
  const next = new Set(after);
  const added = [...next].filter(d => !old.has(d));
  const removed = [...old].filter(d => !next.has(d));
  const reasons = [];
  if (sources.read < sources.total / 2) reasons.push(`only ${sources.read} of ${sources.total} lists could be read`);
  if (!dns) reasons.push('no mail servers were checked');
  else {
    if (dns.checked !== today) reasons.push(`the mail server check is from ${dns.checked}`);
    if (dns.unanswered > dns.asked * MOST_UNANSWERED) reasons.push(`DNS did not answer for ${dns.unanswered} of ${dns.asked} domains`);
  }
  if (added.length > most(MOST_ADDED, old.size)) reasons.push(`${added.length} domains added, more than ${most(MOST_ADDED, old.size)}`);
  if (removed.length > most(MOST_REMOVED, old.size)) reasons.push(`${removed.length} domains removed, more than ${most(MOST_REMOVED, old.size)}`);
  if (ranks.size < POPULAR) reasons.push('the ranking of popular sites could not be read');
  for (const d of ALWAYS_LISTED) if (!next.has(d)) reasons.push(`${d} is missing, so something is wrong`);
  for (const d of added) {
    const rank = ranks.get(d);
    if (rank !== undefined && !services.has(d) && ![...services].some(s => s.endsWith(`.${d}`))) reasons.push(`${d} is a popular site (number ${rank})`);
    if (hasProviderName(d)) reasons.push(`${d} may be a real mail provider`);
  }
  return reasons;
}
