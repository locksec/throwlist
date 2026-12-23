import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { loadSources } from './config.js';
import { observationsAsSource, readObservations } from './observations.js';
import { crawlCounts, parseFakefilter, parseJsonArray, parseLines, parseSourceMap } from './parse.js';
import { repoPath } from './paths.js';

/**
 * @typedef {import('./config.js').Source} Source
 * @typedef {import('./parse.js').SourceData} SourceData
 */

/**
 * @param {Source} source
 * @param {string} text
 * @returns {SourceData}
 */
function parse(source, text) {
  switch (source.format) {
    case 'lines': return parseLines(text);
    case 'json-array': return parseJsonArray(text);
    case 'fakefilter': return parseFakefilter(text);
    case 'source-map': return parseSourceMap(text, { select: source.select, skip: source.skip });
    default: throw new Error(`Unknown format ${source.format}`);
  }
}

/** A short fingerprint of what a source says, to tell when it last changed. @param {SourceData} data */
export const fingerprint = data =>
  createHash('sha256').update([...data].map(([d, s]) => `${d} ${s.last ?? ''}`).sort().join('\n')).digest('hex').slice(0, 16);

/**
 * Reads every source from the files `npm run fetch` downloaded. A source that cannot be read
 * is left out of `current` and named in `failures`.
 */
export function readSources() {
  const sources = loadSources();
  const manifestPath = repoPath('cache', 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { sources: {} };
  /** @type {Map<string, SourceData>} */
  const current = new Map();
  /** @type {Map<string, string>} */
  const failures = new Map();
  /** @type {Map<string, number>} */
  const crawls = new Map();
  for (const source of sources) {
    try {
      if (source.format === 'observations') {
        current.set(source.id, observationsAsSource(readObservations()));
        continue;
      }
      const m = manifest.sources[source.id];
      if (!m) throw new Error('not downloaded; run npm run fetch');
      if (m.error) throw new Error(m.error);
      const text = readFileSync(repoPath(m.file), 'utf8');
      const data = parse(source, text);
      if (data.size === 0) throw new Error('no domains in the answer');
      current.set(source.id, data);
      if (source.format === 'source-map' && source.select === 'crawls') for (const [name, n] of crawlCounts(text)) crawls.set(name, n);
    } catch (err) {
      failures.set(source.id, err instanceof Error ? err.message : String(err));
    }
  }
  return { sources, current, failures, crawls };
}
