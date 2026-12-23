import { existsSync, readFileSync } from 'node:fs';
import { repoPath } from './paths.js';

/** A domain among this many of the world's most visited is more likely a real site than a throwaway one. */
export const POPULAR = 100_000;

/** A provider's name straight before a country's or a general ending: yahoo.co.uk, not gmail.cleantempmail.com. */
const PROVIDER_NAME = /^(?:gmail|googlemail|yahoo|outlook|hotmail|live|icloud|proton|protonmail|gmx|yandex|aol|zoho|fastmail|tutanota|tuta)\.(?:[a-z]{2,4}|(?:com?|net|org)\.[a-z]{2})$/;

/** @param {string} domain */
export const hasProviderName = domain => PROVIDER_NAME.test(domain);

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

/** The ranking `npm run fetch` downloaded, or an empty one. */
export function readRanks() {
  const path = repoPath('cache', 'popular.csv');
  return existsSync(path) ? parseRanks(readFileSync(path, 'utf8')) : new Map();
}
