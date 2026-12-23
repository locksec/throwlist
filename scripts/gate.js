// Decides whether an automatic update may publish by itself: compares domains.txt with the
// published one on main, and looks at how the run went. Prints the reasons to wait and exits
// with 1, or exits with 0.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { loadServices, loadSources } from '../src/config.js';
import { today } from '../src/dates.js';
import { holdReasons } from '../src/gate.js';
import { readSources } from '../src/load.js';
import { repoPath } from '../src/paths.js';
import { readRanks } from '../src/popular.js';
import { readList } from '../src/publish.js';

const published = execFileSync('git', ['show', 'origin/main:domains.txt'], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n').filter(Boolean);
const answers = repoPath('cache', 'mail.json');
const lists = loadSources().filter(s => s.url);
const { failures } = readSources();
const reasons = holdReasons({
  before: published,
  after: readList('domains.txt'),
  ranks: readRanks(),
  services: new Set(loadServices().map(s => s.id)),
  dns: existsSync(answers) ? JSON.parse(readFileSync(answers, 'utf8')) : null,
  today: today(),
  sources: { read: lists.filter(s => !failures.has(s.id)).length, total: lists.length },
});
if (reasons.length) {
  console.log(`This update waits for a maintainer:\n\n${reasons.map(r => `- ${r}`).join('\n')}`);
  process.exit(1);
}
console.log('Nothing unusual: this update can publish by itself.');
