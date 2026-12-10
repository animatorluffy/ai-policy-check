// Finds open issues in a project that nobody is working on yet: no one
// assigned, no open pull request for it, and no one who offered to fix it.

import { checkIssueStatus } from './issue.js';

// Labels that say an issue is not waiting for a fix.
const DEAD_LABEL = /\b(?:wont[\s-]?fix|won'?t[\s-]?fix|duplicate|invalid|not[\s-]planned|stale|on[\s-]hold|blocked|needs[\s-](?:triage|info|repro(?:duction)?|discussion|design|decision)|discussion|question)\b/i;
// Labels that say the maintainers want outside help.
const WANTED_LABEL = /help[\s-]wanted|contributions?[\s-]welcome|up[\s-]for[\s-]grabs|good[\s-]first[\s-]issue|beginner|first[\s-]timers?|easy|starter/i;
const BEGINNER_LABEL = /good[\s-]first[\s-]issue|beginner|first[\s-]timers?|starter/i;

const DAY = 24 * 60 * 60 * 1000;
const labelNames = (issue) => (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name));

// Cheap checks on the issue list itself, before any extra request.
// Returns the issues worth a closer look, best first, and why the rest were left out.
export function preFilter(issues, { skipBeginner = false } = {}) {
  const skipped = { assigned: 0, label: 0, beginner: 0 };
  const candidates = [];
  for (const issue of issues) {
    if (issue.pull_request) continue; // the issues list includes pull requests
    const labels = labelNames(issue);
    if ((issue.assignees ?? []).length || issue.assignee) skipped.assigned++;
    else if (labels.some((l) => DEAD_LABEL.test(l))) skipped.label++;
    else if (skipBeginner && labels.some((l) => BEGINNER_LABEL.test(l))) skipped.beginner++;
    else candidates.push(issue);
  }
  // Issues the maintainers asked help for come first; the list is already newest-activity first.
  const wanted = (issue) => (labelNames(issue).some((l) => WANTED_LABEL.test(l)) ? 0 : 1);
  candidates.sort((a, b) => wanted(a) - wanted(b));
  return { candidates, skipped };
}

// Looks closer at the candidates (comments and linked pull requests) until
// `limit` free issues are found or `maxChecks` issues were checked.
export async function findFreeIssues(client, owner, repo, { repoFullName, limit = 10, maxChecks = limit * 2, label, skipBeginner, now = Date.now() } = {}) {
  // Search first: one request that already drops assigned issues and issues
  // with a linked pull request, so fewer closer checks are wasted. Search can
  // fail (it has its own rate limit), so fall back to the plain issue list.
  let source = 'search';
  let found = await client.searchUnclaimedIssues(owner, repo, { label }).catch(() => null);
  if (!found) {
    source = 'list';
    const items = await client.listOpenIssues(owner, repo, { label });
    found = { total: items.filter((i) => !i.pull_request).length, items };
  }
  const issues = found.items;
  const { candidates, skipped } = preFilter(issues, { skipBeginner });
  const free = [];
  const taken = { claimed: 0, taken: 0, 'pr-mentioned': 0, 'maybe-fixed': 0, waiting: 0 };
  let checked = 0;
  for (const issue of candidates) {
    if (free.length >= limit || checked >= maxChecks) break;
    checked++;
    const details = await client.getIssueDetails(owner, repo, issue);
    const status = checkIssueStatus({ ...details, repoFullName, now });
    if (status.availability === 'free') {
      free.push({
        number: status.number,
        title: status.title,
        url: status.url,
        labels: status.labels,
        comments: issue.comments ?? 0,
        updatedDaysAgo: issue.updated_at ? Math.max(0, Math.floor((now - Date.parse(issue.updated_at)) / DAY)) : null,
        helpWanted: status.labels.some((l) => WANTED_LABEL.test(l)),
      });
    } else if (status.availability in taken) {
      taken[status.availability]++;
    }
  }
  return {
    source,
    openIssues: found.total,
    checked,
    // Search can find more issues than the 100 it returns; count those too.
    unchecked: Math.max(0, found.total - (issues.filter((i) => !i.pull_request).length - candidates.length) - checked),
    skipped: { ...skipped, ...taken },
    free,
  };
}
