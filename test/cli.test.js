import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseArgs, run } from '../src/cli.js';
import { parseTarget } from '../src/github.js';

test('parseTarget reads owner/repo, issue links and pull request links', () => {
  assert.deepEqual(parseTarget('immich-app/immich'), { owner: 'immich-app', repo: 'immich', issue: undefined });
  assert.deepEqual(parseTarget('immich-app/immich#42'), { owner: 'immich-app', repo: 'immich', issue: 42 });
  assert.deepEqual(parseTarget('https://github.com/temporalio/sdk-typescript/issues/1656'), {
    owner: 'temporalio',
    repo: 'sdk-typescript',
    issue: 1656,
  });
  assert.deepEqual(parseTarget('github.com/ag2ai/faststream.git'), { owner: 'ag2ai', repo: 'faststream', issue: undefined });
  assert.deepEqual(parseTarget('https://github.com/a/b/pull/7'), { owner: 'a', repo: 'b', issue: 7 });
  assert.equal(parseTarget('not a repo'), null);
});

test('parseArgs reads flags', () => {
  assert.deepEqual(parseArgs(['a/b', '--issue', '5', '--json']), {
    json: true,
    failOnBan: false,
    help: false,
    version: false,
    issue: 5,
    target: 'a/b',
  });
});

function fakeGitHub(routes) {
  return async (url) => {
    const body = routes[url];
    if (body === undefined) return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
    return { ok: true, status: 200, json: async () => body, text: async () => body };
  };
}

function capture() {
  let text = '';
  return { stream: { write: (chunk) => (text += chunk), isTTY: false }, read: () => text };
}

const API = 'https://api.github.com';
const banningRepo = {
  [`${API}/repos/demo/app`]: { full_name: 'demo/app', html_url: 'https://github.com/demo/app', owner: { login: 'demo' } },
  [`${API}/repos/demo/app/contents/`]: [{ type: 'file', name: 'CONTRIBUTING.md', path: 'CONTRIBUTING.md', download_url: 'raw://c' }],
  'raw://c': '## Use of AI\n\nPlease do not open pull requests generated with an LLM.\n\nLLMs must not be used on good first issue issues.',
  [`${API}/repos/demo/app/issues/3`]: { title: 'Fix the button', labels: [{ name: 'good first issue' }] },
};

test('run prints a banned verdict and flags a beginner issue', async () => {
  const out = capture();
  const code = await run(['demo/app', '--issue', '3'], {
    stdout: out.stream,
    stderr: out.stream,
    env: {},
    fetchImpl: fakeGitHub(banningRepo),
  });
  assert.equal(code, 0);
  assert.match(out.read(), /AI help looks BANNED/);
  assert.match(out.read(), /This is a beginner issue and this project bans AI on it/);
});

test('--fail-on-ban exits with code 2 and --json prints JSON', async () => {
  const out = capture();
  const code = await run(['demo/app', '--json', '--fail-on-ban'], {
    stdout: out.stream,
    stderr: out.stream,
    env: {},
    fetchImpl: fakeGitHub(banningRepo),
  });
  assert.equal(code, 2);
  assert.equal(JSON.parse(out.read()).verdict, 'banned');
});

test('a missing repository gives a clear error and exit code 1', async () => {
  const out = capture();
  const code = await run(['demo/missing'], { stdout: out.stream, stderr: out.stream, env: {}, fetchImpl: fakeGitHub({}) });
  assert.equal(code, 1);
  assert.match(out.read(), /not found/);
});

test('--issue shows whether the issue is free', async () => {
  const routes = {
    ...banningRepo,
    [`${API}/repos/demo/app/issues/4`]: {
      number: 4,
      title: 'Crash on save',
      state: 'open',
      labels: [],
      assignees: [],
      comments: 1,
      user: { login: 'reporter', type: 'User' },
      created_at: '2026-12-01T00:00:00Z',
      body: 'It crashes.',
    },
    [`${API}/repos/demo/app/issues/4/comments?per_page=100&page=1`]: [
      { user: { login: 'helper', type: 'User' }, created_at: '2026-12-02T00:00:00Z', body: 'Can I work on this?' },
    ],
  };
  const out = capture();
  const code = await run(['https://github.com/demo/app/issues/4'], {
    stdout: out.stream,
    stderr: out.stream,
    env: {},
    fetchImpl: fakeGitHub(routes),
  });
  assert.equal(code, 0);
  assert.match(out.read(), /Is it free\? ! Someone offered to work on it/);
  assert.match(out.read(), /@helper offered .*"Can I work on this\?"/);
});

test('the report includes a "Before you open a PR" checklist', async () => {
  const routes = {
    ...banningRepo,
    [`${API}/repos/demo/app`]: { ...banningRepo[`${API}/repos/demo/app`], default_branch: 'main' },
    'raw://c': 'Please sign off your commits with git commit -s.\n\nPlease open pull requests against the `develop` branch.',
  };
  const out = capture();
  await run(['demo/app'], { stdout: out.stream, stderr: out.stream, env: {}, fetchImpl: fakeGitHub(routes) });
  assert.match(out.read(), /Before you open a PR:/);
  assert.match(out.read(), /\[ \] Sign off every commit/);
  assert.match(out.read(), /\[ \] Open your PR against the `develop` branch, not `main`\./);
});
