const API = 'https://api.github.com';

const WANTED = {
  '': ['contributing.md', 'contributing', 'agents.md', 'claude.md', 'gemini.md', 'ai_policy.md', 'ai-policy.md', 'ai.md'],
  '.github': ['contributing.md', 'ai_policy.md', 'ai-policy.md', 'copilot-instructions.md', 'pull_request_template.md'],
  docs: ['contributing.md', 'ai_policy.md', 'ai-policy.md'],
};
const ORG_WANTED = ['ai_policy.md', 'ai-policy.md'];

export class GitHubError extends Error {}

export function parseTarget(input) {
  const text = String(input ?? '').trim();
  const match =
    text.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/(?:issues|pull)\/(\d+))?\/?(?:[?#].*)?$/i) ??
    text.match(/^([\w.-]+)\/([\w.-]+?)(?:#(\d+))?$/);
  if (!match) return null;
  return { owner: match[1], repo: match[2], issue: match[3] ? Number(match[3]) : undefined };
}

export function createClient({ token, fetchImpl = globalThis.fetch } = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'ai-policy-check' };
  if (token) headers.Authorization = `Bearer ${token}`;

  async function api(path) {
    const res = await fetchImpl(`${API}${path}`, { headers });
    if (res.status === 404) return null;
    if (res.status === 403 || res.status === 429) {
      throw new GitHubError(
        'GitHub rate limit reached. Wait an hour, or set a GITHUB_TOKEN environment variable to get a higher limit.',
      );
    }
    if (!res.ok) throw new GitHubError(`GitHub API error ${res.status} for ${path}`);
    return res.json();
  }

  async function text(url) {
    const res = await fetchImpl(url, { headers: { 'User-Agent': 'ai-policy-check' } });
    if (!res.ok) throw new GitHubError(`Could not download ${url} (${res.status})`);
    return res.text();
  }

  async function listWanted(owner, repo, dir, names) {
    const entries = await api(`/repos/${owner}/${repo}/contents/${dir}`);
    if (!Array.isArray(entries)) return [];
    return entries.filter((e) => e.type === 'file' && names.includes(e.name.toLowerCase()));
  }

  async function collectPolicyFiles(owner, repo) {
    const info = await api(`/repos/${owner}/${repo}`);
    if (!info) throw new GitHubError(`Repository ${owner}/${repo} not found (or it is private).`);
    const fullName = info.full_name;

    const found = [];
    for (const [dir, names] of Object.entries(WANTED)) {
      for (const entry of await listWanted(owner, repo, dir, names)) {
        found.push({ path: entry.path, label: entry.path, url: entry.download_url });
      }
    }

    const owners = info.owner?.login ?? owner;
    if (repo.toLowerCase() !== '.github') {
      const hasContributing = found.some((f) => /contributing/i.test(f.path));
      const orgNames = hasContributing ? ORG_WANTED : [...ORG_WANTED, 'contributing.md'];
      for (const entry of await listWanted(owners, '.github', '', orgNames)) {
        found.push({ path: entry.path, label: `${owners}/.github: ${entry.path}`, url: entry.download_url });
      }
    }

    const files = await Promise.all(found.map(async (f) => ({ ...f, text: await text(f.url) })));
    return { fullName, url: info.html_url, files };
  }

  // GitHub returns at most 100 items per request, so read up to a few pages.
  async function apiPages(path, maxPages = 3) {
    const items = [];
    for (let page = 1; page <= maxPages; page++) {
      const batch = await api(`${path}?per_page=100&page=${page}`);
      if (!Array.isArray(batch)) break;
      items.push(...batch);
      if (batch.length < 100) break;
    }
    return items;
  }

  async function getIssue(owner, repo, number) {
    const found = await api(`/repos/${owner}/${repo}/issues/${number}`);
    if (!found) throw new GitHubError(`Issue #${number} not found in ${owner}/${repo}.`);
    const issue = { ...found, number: found.number ?? number };
    if (issue.pull_request) return { issue, comments: [], timeline: [] };
    const [comments, timeline] = await Promise.all([
      issue.comments ? apiPages(`/repos/${owner}/${repo}/issues/${number}/comments`) : [],
      apiPages(`/repos/${owner}/${repo}/issues/${number}/timeline`),
    ]);
    return { issue, comments, timeline };
  }

  return { collectPolicyFiles, getIssue };
}
