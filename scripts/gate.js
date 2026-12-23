// Decides whether an automatic update may merge by itself: compares domains.txt with the published one on main and with
// cache/popular.csv, a ranking of popular sites. Prints the reasons to wait and exits with 1, or exits with 0.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { holdReasons, parseRanks } from '../src/gate.js';
import { repoPath } from '../src/paths.js';
import { readList } from '../src/publish.js';

const published = execFileSync('git', ['show', 'origin/main:domains.txt'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter(Boolean);
const popular = repoPath('cache', 'popular.csv');
const reasons = holdReasons({
  before: published,
  after: readList('domains.txt'),
  ranks: existsSync(popular) ? parseRanks(readFileSync(popular, 'utf8')) : new Map(),
});
if (reasons.length) {
  console.log(`This update waits for a maintainer:\n\n${reasons.map(r => `- ${r}`).join('\n')}`);
  process.exit(1);
}
console.log('Nothing unusual: this update can merge by itself.');
