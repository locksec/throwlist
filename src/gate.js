/** An update that changes more of the list than this waits for a maintainer. A usual week adds up to about 1,200. */
export const MOST_ADDED = 1500;
export const MOST_REMOVED = 300;
/** A new domain among this many of the world's most visited is more likely a real site than a throwaway one. */
export const POPULAR = 100_000;

/** A provider's name straight before a country's or a general ending: yahoo.co.uk, not gmail.cleantempmail.com. */
const OWN_NAME = /^(?:gmail|googlemail|yahoo|outlook|hotmail|live|icloud|proton|protonmail|gmx|yandex|aol|zoho|fastmail|tutanota|tuta)\.(?:[a-z]{2,4}|(?:com?|net|org)\.[a-z]{2})$/;

/**
 * Why an update should wait for a maintainer instead of merging by itself; empty when it needn't.
 * @param {object} input
 * @param {Iterable<string>} input.before The published list.
 * @param {Iterable<string>} input.after The list the update would publish.
 * @param {Map<string, number>} input.ranks Popular domains and their rank.
 * @returns {string[]}
 */
export function holdReasons({ before, after, ranks }) {
  const old = new Set(before);
  const next = new Set(after);
  const added = [...next].filter(d => !old.has(d));
  const removed = [...old].filter(d => !next.has(d));
  const reasons = [];
  if (added.length > MOST_ADDED) reasons.push(`${added.length} domains added, more than ${MOST_ADDED}`);
  if (removed.length > MOST_REMOVED) reasons.push(`${removed.length} domains removed, more than ${MOST_REMOVED}`);
  if (ranks.size < POPULAR) reasons.push('the ranking of popular sites could not be read');
  for (const d of added) {
    const rank = ranks.get(d);
    if (rank !== undefined && rank <= POPULAR) reasons.push(`${d} is a popular site (number ${rank})`);
    if (OWN_NAME.test(d)) reasons.push(`${d} may be a real mail provider`);
  }
  return reasons;
}

/**
 * Reads a ranking of "rank,domain" lines, such as Tranco's.
 * @param {string} csv
 * @returns {Map<string, number>}
 */
export function parseRanks(csv) {
  const ranks = new Map();
  for (const line of csv.split(/\r?\n/)) {
    const m = /^(\d+),(\S+)$/.exec(line);
    if (m && Number(m[1]) <= POPULAR) ranks.set(m[2], Number(m[1]));
  }
  return ranks;
}
