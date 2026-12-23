// Merges the downloaded lists with Throwlist's own observations, keeps the domains with
// proof, and writes the published files. The change report goes to report.md, and anything
// a person should look into to cache/problems.json. Reads only local files: run
// `npm run fetch` and `npm run dns` first.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { domainMap, loadAllowlist, loadMailServers, loadRelays, loadServices } from '../src/config.js';
import { today as day } from '../src/dates.js';
import { healthProblems, updateHealth } from '../src/health.js';
import { fingerprint, readSources } from '../src/load.js';
import { throwawayServers } from '../src/mailservers.js';
import { merge } from '../src/merge.js';
import { repoPath } from '../src/paths.js';
import { readRanks } from '../src/popular.js';
import { loadPsl } from '../src/psl.js';
import { readRelease, writeList, writeRelease } from '../src/publish.js';
import { buildReport, unknownServers } from '../src/report.js';

const today = day();
/** @param {string[]} file */
const readJson = (...file) => (existsSync(repoPath(...file)) ? JSON.parse(readFileSync(repoPath(...file), 'utf8')) : null);

const answers = readJson('cache', 'mail.json');
if (!answers) throw new Error('cache/mail.json is missing; run npm run dns first');
const mail = new Map(Object.entries(answers.mail));
const addresses = new Map(Object.entries(answers.addresses));
const servers = throwawayServers(loadMailServers(), addresses, new Set(answers.provider_addresses));

const last = readRelease();
const services = loadServices();
const { sources, current, failures, crawls } = readSources();
const health = updateHealth(readJson('data', 'health.json') ?? { sources: {}, crawls: {} }, {
  today,
  sources: new Map([...current].filter(([id]) => sources.find(s => s.id === id)?.format !== 'observations').map(([id, data]) => [id, { count: data.size, fingerprint: fingerprint(data) }])),
  crawls,
});

const result = merge({
  sources,
  current,
  undated: new Map(Object.entries(health.sources).map(([id, h]) => [id, h.changed])),
  previous: new Map(last.domains.map(e => [e.domain, e])),
  allowlist: domainMap(loadAllowlist()),
  relays: domainMap(loadRelays()),
  psl: loadPsl(),
  today,
  mail,
  addresses,
  wildcards: new Map(Object.entries(answers.wildcards)),
  servers,
  sites: new Set(services.flatMap(s => s.own ?? [])),
  services: new Set(services.map(s => s.id)),
  ranks: readRanks(),
});

writeRelease({
  generated: today,
  count: result.listed.size,
  mx_checked: answers.checked,
  source_counts: Object.fromEntries(sources.map(s => [s.id, result.counts.get(s.id) ?? last.source_counts[s.id] ?? 0])),
  domains: [...result.listed.values()],
});
writeList('allowlist.txt', domainMap(loadAllowlist()).keys());
writeList('relays.txt', domainMap(loadRelays()).keys());
writeFileSync(repoPath('data', 'health.json'), JSON.stringify(health, null, 2) + '\n');

const problems = healthProblems({
  health,
  today,
  sources,
  failures,
  services,
  lostServers: [...servers.names.keys()].filter(h => addresses.get(h)?.length === 0),
  sharedServers: servers.shared,
});
writeFileSync(repoPath('cache', 'problems.json'), JSON.stringify(problems, null, 2));

const report = buildReport({
  today,
  result,
  sources,
  failures,
  dns: { asked: answers.asked, unanswered: answers.unanswered },
  problems,
  unknown: unknownServers(result, mail),
  collectNotes: readJson('cache', 'collect.json')?.notes ?? [],
});
writeFileSync(repoPath('report.md'), report);
updateChangelog(today, result.listed.size, result.added.length, result.removed.size, last.domains.length === 0);
console.log(report);

/**
 * Adds or replaces today's entry at the top of CHANGELOG.md, keeping anything written by
 * hand under the counts.
 * @param {string} date
 * @param {number} total
 * @param {number} added
 * @param {number} removed
 * @param {boolean} first
 */
function updateChangelog(date, total, added, removed, first) {
  const path = repoPath('CHANGELOG.md');
  const intro = '# Changelog\n\nEach release is tagged with its date. Counts are domains in domains.txt.';
  const parts = (existsSync(path) ? readFileSync(path, 'utf8') : intro).split(/\n(?=## )/).map(p => p.trim());
  const heading = `## v${date.replaceAll('-', '.')}`;
  const n = total.toLocaleString('en-US');
  const line = first ? `${n} domains. First release.` : `${n} domains: ${added.toLocaleString('en-US')} added, ${removed.toLocaleString('en-US')} removed.`;
  const notes = parts.find(p => p.split('\n')[0] === heading)?.split('\n').slice(3).join('\n').trim();
  const kept = parts.slice(1).filter(p => p.split('\n')[0] !== heading);
  writeFileSync(path, [parts[0], `${heading}\n\n${line}${notes ? `\n\n${notes}` : ''}`, ...kept].join('\n\n') + '\n');
}
