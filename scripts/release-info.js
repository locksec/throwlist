// Prints release.json for a tag: what the release holds, and each file's SHA-256.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { repoPath } from '../src/paths.js';
import { readRelease } from '../src/publish.js';

const tag = process.argv[2];
if (!tag) throw new Error('Usage: node scripts/release-info.js <tag>');
const files = Object.fromEntries(['domains.txt', 'allowlist.txt', 'relays.txt'].map(file => {
  const text = readFileSync(repoPath(file));
  return [file, { domains: text.toString('utf8').split('\n').filter(Boolean).length, sha256: createHash('sha256').update(text).digest('hex') }];
}));
console.log(JSON.stringify({ release: tag, generated: readRelease().generated, files }, null, 2));
