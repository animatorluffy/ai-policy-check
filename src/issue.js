// Works out whether an issue is free to work on: is it closed, is someone
// assigned, is there an open pull request for it, or did someone say they
// would fix it?

const WHO = String.raw`(?:i'?d|i would|i'?ll|i will|i want to|i wanna|i can|let me|i'?m going to|i am going to|i'?m gonna|happy to|glad to|i'?m happy to|i am happy to)`;
const HOW = String.raw`(?:like to |love to |be happy to |be glad to |try to )?`;
const DO = String.raw`(?:work on|pick (?:this|it) up|pick up (?:this|it)|take (?:this|it)(?! (?:a|into))|take (?:this|it) on|tackle|fix (?:this|it)|handle (?:this|it)|grab (?:this|it)|(?:open|send|submit|raise|make|create|put up) (?:a |the )?(?:pr|pull request|fix|patch))`;

const CLAIM = new RegExp(
  [
    String.raw`\b${WHO}\s+${HOW}${DO}\b`,
    String.raw`\b(?:can|could|may) i (?:please )?(?:work on|take|pick|tackle|fix|handle|grab|get assigned|be assigned)\b`,
    String.raw`\b(?:please )?assign (?:this |it )?(?:issue )?(?:to )?me\b`,
    String.raw`^\/assign\b`,
    String.raw`\b(?:i'?m|i am) (?:currently |already |now )?(?:working on (?:this|it|a fix|a pr|a patch)|on it)\b`,
    String.raw`^\[x\].*\b(?:willing|submit|open a|send a|work on|fix|implement|contribute)\b`,
  ].join('|'),
  'i',
);

const RELEASE =
  /\b(?:no longer|not (?:going to|able to) (?:work|fix|finish)|can'?t (?:work on|finish|continue)|cannot (?:work on|finish|continue)|won'?t be able to|feel free to (?:take|pick|grab|work)|someone else can|anyone (?:else )?can (?:take|pick)|go ahead and take|unassign me|dropping this|giving up on)\b/i;

const DAY = 24 * 60 * 60 * 1000;

export const isBot = (user) => !user || user.type === 'Bot' || /\[bot\]$/i.test(user.login ?? '');

// The lines someone wrote themselves: no code blocks, no quoted replies.
function ownLines(markdown) {
  const lines = [];
  let fence = false;
  for (const raw of String(markdown ?? '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
    if (/^\s{0,3}(?:```|~~~)/.test(raw)) {
      fence = !fence;
      continue;
    }
    if (fence || /^\s*>/.test(raw)) continue;
    const line = raw
      .replace(/^\s*#{1,6}\s+/, '')
      .replace(/^\s*[-*+]\s+(?=\[[xX ]\])/, '')
      .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\*\*|__|`/g, '')
      .trim();
    if (line) lines.push(line);
  }
  return lines;
}

function shorten(text, max = 100) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// Returns the sentence in which someone offers to work on the issue, or null.
export function findClaim(markdown) {
  for (const line of ownLines(markdown)) {
    if (/^\[ \]/.test(line)) continue;
    for (const sentence of line.split(/(?<=[.!?])\s+/)) {
      if (CLAIM.test(sentence)) return shorten(sentence.replace(/^\[[xX]\]\s*/, ''));
    }
  }
  return null;
}

export const findRelease = (markdown) => ownLines(markdown).some((line) => RELEASE.test(line));

function pullRequestsFromTimeline(timeline, repoFullName) {
  const byNumber = new Map();
  for (const event of timeline ?? []) {
    const source = event.source?.issue;
    if (event.event !== 'cross-referenced' || !source?.pull_request) continue;
    if (repoFullName && source.repository?.full_name?.toLowerCase() !== repoFullName.toLowerCase()) continue;
    byNumber.set(source.number, {
      number: source.number,
      title: source.title,
      author: source.user?.login,
      url: source.html_url,
      state: source.pull_request.merged_at ? 'merged' : source.state,
    });
  }
  return [...byNumber.values()];
}

export function checkIssueStatus({ issue, comments = [], timeline = [], repoFullName, now = Date.now() }) {
  const base = {
    number: issue.number,
    title: issue.title,
    url: issue.html_url,
    labels: (issue.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name)),
  };
  if (issue.pull_request) return { ...base, availability: 'pull-request' };

  const assignees = (issue.assignees ?? (issue.assignee ? [issue.assignee] : [])).map((a) => a.login);
  const pullRequests = pullRequestsFromTimeline(timeline, repoFullName);
  const openPullRequests = pullRequests.filter((pr) => pr.state === 'open');

  const posts = [{ user: issue.user, created_at: issue.created_at, body: issue.body }, ...comments]
    .filter((post) => !isBot(post.user))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));

  const claims = [];
  for (const [index, post] of posts.entries()) {
    const quote = findClaim(post.body);
    if (!quote) continue;
    const user = post.user.login;
    if (claims.some((c) => c.user === user)) continue;
    const released = posts.slice(index + 1).some((later) => later.user.login === user && findRelease(later.body));
    claims.push({
      user,
      date: post.created_at,
      daysAgo: Math.max(0, Math.floor((now - Date.parse(post.created_at)) / DAY)),
      quote,
      released,
    });
  }
  const activeClaims = claims.filter((c) => !c.released);

  let availability = 'free';
  if (issue.state === 'closed') availability = 'closed';
  else if (assignees.length || openPullRequests.length) availability = 'taken';
  else if (activeClaims.length) availability = 'claimed';

  return { ...base, state: issue.state, availability, assignees, pullRequests, claims };
}
