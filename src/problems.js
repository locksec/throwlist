/** The one issue the weekly update keeps, so a problem reaches a person without holding anything up. */
export const TITLE = 'The weekly update needs a look';

/**
 * What to do with the issue after a run.
 * @param {{ problems: string[], open: { number: number, body: string } | null, today: string }} input
 * @returns {{ action: 'none' } | { action: 'create' | 'comment' | 'edit' | 'close', body: string, comment: string }}
 */
export function issueAction({ problems, open, today }) {
  const body = [
    'The weekly update found these. This issue keeps itself up to date and closes when they are gone.',
    '',
    ...problems.map(p => `- ${p}`),
    '',
  ].join('\n');
  if (!problems.length) return open ? { action: 'close', body: open.body, comment: `Nothing left to look at on ${today}.` } : { action: 'none' };
  if (!open) return { action: 'create', body, comment: '' };
  // Only a new problem is worth another email.
  const known = new Set(open.body.split(/\r?\n/));
  const fresh = problems.filter(p => !known.has(`- ${p}`));
  if (fresh.length) return { action: 'comment', body, comment: `New on ${today}:\n\n${fresh.map(p => `- ${p}`).join('\n')}` };
  const listed = [...known].filter(line => line.startsWith('- ')).length;
  return listed > problems.length ? { action: 'edit', body, comment: '' } : { action: 'none' };
}
