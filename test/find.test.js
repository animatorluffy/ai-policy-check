import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findFreeIssues, preFilter } from '../src/find.js';
import { run } from '../src/cli.js';

const NOW = Date.parse('2026-12-08T12:00:00Z');
const user = (login) => ({ login, type: 'User' });
const issue = (number, extra = {}) => ({
  number,
  title: `Issue ${number}`,
  html_url: `https://github.com/demo/app/issues/${number}`,
  state: 'open',
  labels: [],
  assignees: [],
  comments: 0,
  user: user('reporter'),
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-05T00:00:00Z',
  body: 'Something is broken.',
  ...extra,
});

test('preFilter drops pull requests, assigned issues and dead labels, and puts help-wanted first', () => {
  const { candidates, skipped } = preFilter([
    issue(1),
    issue(2, { pull_request: {} }),
    issue(3, { assignees: [user('dev')] }),
    issue(4, { labels: [{ name: 'wontfix' }] }),
    issue(5, { labels: [{ name: 'question' }] }),
    issue(6, { labels: [{ name: 'help wanted' }] }),
    issue(7, { labels: ['good first issue'] }),
  ]);
  assert.deepEqual(candidates.map((i) => i.number), [6, 7, 1]);
  assert.deepEqual(skipped, { assigned: 1, label: 2, beginner: 0 });
});

test('preFilter leaves out beginner issues when the project bans AI on them', () => {
  const { candidates, skipped } = preFilter([issue(1), issue(2, { labels: [{ name: 'good first issue' }] })], { skipBeginner: true });
  assert.deepEqual(candidates.map((i) => i.number), [1]);
  assert.equal(skipped.beginner, 1);
});

function fakeClient(issues, details = {}) {
  const calls = [];
  return {
    calls,
    listOpenIssues: async () => issues,
    getIssueDetails: async (_o, _r, found) => {
      calls.push(found.number);
      return { issue: found, comments: [], timeline: [], ...details[found.number] };
    },
  };
}

test('findFreeIssues keeps only issues nobody is on', async () => {
  const openPr = {
    timeline: [
      {
        event: 'cross-referenced',
        source: { issue: { number: 90, title: 'Fix', state: 'open', user: user('x'), pull_request: {}, repository: { full_name: 'demo/app' } } },
      },
    ],
  };
  const claimed = { comments: [{ user: user('helper'), created_at: '2026-12-06T00:00:00Z', body: "I'd like to work on this." }] };
  const client = fakeClient([issue(1), issue(2), issue(3, { comments: 1 })], { 2: openPr, 3: claimed });
  const result = await findFreeIssues(client, 'demo', 'app', { repoFullName: 'demo/app', now: NOW });
  assert.deepEqual(result.free.map((i) => i.number), [1]);
  assert.equal(result.free[0].updatedDaysAgo, 3);
  assert.deepEqual(result.skipped, { assigned: 0, label: 0, beginner: 0, taken: 1, claimed: 1 });
  assert.equal(result.checked, 3);
});

test('findFreeIssues stops at the limit, so it saves GitHub requests', async () => {
  const client = fakeClient(Array.from({ length: 20 }, (_, i) => issue(i + 1)));
  const result = await findFreeIssues(client, 'demo', 'app', { limit: 3, now: NOW });
  assert.equal(result.free.length, 3);
  assert.deepEqual(client.calls, [1, 2, 3]);
  assert.equal(result.unchecked, 17);
});

// ---- CLI ---------------------------------------------------------------------------

const API = 'https://api.github.com';
function fakeGitHub(routes, seen = []) {
  return async (url) => {
    seen.push(url);
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    return { ok: true, status: 200, json: async () => body, text: async () => body };
  };
}
function capture() {
  let text = '';
  return { stream: { write: (chunk) => (text += chunk), isTTY: false }, read: () => text };
}
const repo = (policy) => ({
  [`${API}/repos/demo/app`]: { full_name: 'demo/app', html_url: 'https://github.com/demo/app', owner: { login: 'demo' } },
  [`${API}/repos/demo/app/contents/`]: [{ type: 'file', name: 'CONTRIBUTING.md', path: 'CONTRIBUTING.md', download_url: 'raw://c' }],
  'raw://c': policy,
});

test('--find lists free issues with a star for help wanted', async () => {
  const routes = {
    ...repo('You may use AI tools, but you must understand your change.'),
    [`${API}/repos/demo/app/issues?state=open&sort=updated&direction=desc&per_page=100`]: [
      issue(1),
      issue(2, { labels: [{ name: 'help wanted' }] }),
      issue(3, { assignees: [user('dev')] }),
    ],
  };
  const out = capture();
  const code = await run(['demo/app', '--find'], { stdout: out.stream, stderr: out.stream, env: {}, fetchImpl: fakeGitHub(routes), now: NOW });
  const text = out.read();
  assert.equal(code, 0);
  assert.match(text, /Free issues:\n {2}★ #2 {2}Issue 2\n.*help wanted; 0 comments, updated 3 days ago/);
  assert.match(text, / {4}#1 {2}Issue 1/);
  assert.match(text, /Left out: 1 assigned\./);
  assert.doesNotMatch(text, /Before you open a PR/);
});

test('--find does not search a project that bans AI', async () => {
  const seen = [];
  const routes = repo('Please do not open pull requests generated with an LLM.');
  const out = capture();
  await run(['demo/app', '--find', '--json'], { stdout: out.stream, stderr: out.stream, env: {}, fetchImpl: fakeGitHub(routes, seen), now: NOW });
  assert.deepEqual(JSON.parse(out.read()).find, { stopped: 'banned' });
  assert.ok(!seen.some((url) => url.includes('/issues?')), 'no issue search for a banned project');
});

test('--find with an issue link or a bad --limit is an error', async () => {
  const out = capture();
  assert.equal(await run(['demo/app#3', '--find'], { stdout: out.stream, stderr: out.stream, env: {}, fetchImpl: fakeGitHub({}) }), 1);
  assert.match(out.read(), /Give a project link, not an issue/);
  assert.equal(await run(['demo/app', '--find', '--limit', '0'], { stdout: out.stream, stderr: out.stream, env: {}, fetchImpl: fakeGitHub({}) }), 1);
  assert.match(out.read(), /--limit needs a positive number/);
});
