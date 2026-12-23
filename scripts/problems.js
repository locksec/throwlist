// Tells a person about anything the weekly update found but could not fix: a list that
// stopped changing, a reader that stopped working, an update waiting for review. Keeps one
// open issue on GitHub, through the `gh` command. Pass any further problem as an argument.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { today } from '../src/dates.js';
import { repoPath } from '../src/paths.js';
import { issueAction, TITLE } from '../src/problems.js';

/** @param {string[]} args @param {string} [input] */
const gh = (args, input) => execFileSync('gh', args, { encoding: 'utf8', input });

const path = repoPath('cache', 'problems.json');
const problems = [...process.argv.slice(2).filter(Boolean), ...(existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [])];
/** @type {{ number: number, title: string, body: string }[]} */
const issues = JSON.parse(gh(['issue', 'list', '--state', 'open', '--limit', '100', '--json', 'number,title,body']));
const open = issues.find(i => i.title === TITLE) ?? null;
const todo = issueAction({ problems, open, today: today() });

if (todo.action === 'create') gh(['issue', 'create', '--title', TITLE, '--body-file', '-'], todo.body);
else if (todo.action === 'comment' || todo.action === 'edit') {
  gh(['issue', 'edit', String(open?.number), '--body-file', '-'], todo.body);
  if (todo.comment) gh(['issue', 'comment', String(open?.number), '--body-file', '-'], todo.comment);
} else if (todo.action === 'close') gh(['issue', 'close', String(open?.number), '--comment', todo.comment]);
console.log(`${problems.length} problem${problems.length === 1 ? '' : 's'}; issue: ${todo.action}.`);
