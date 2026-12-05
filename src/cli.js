import { readFileSync } from 'node:fs';
import { analyze, isAIFile } from './classify.js';
import { createClient, GitHubError, parseTarget } from './github.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

const HELP = `ai-policy-check ${version}

Check whether an open source project allows AI-assisted contributions.

Usage:
  ai-policy-check <owner/repo>              e.g. immich-app/immich
  ai-policy-check <github url>              repo, issue or pull request link
  ai-policy-check <owner/repo> --issue 123  also check that issue's labels

Options:
  --issue <n>        check an issue too (beginner labels often have stricter rules)
  --json             print the result as JSON
  --fail-on-ban      exit with code 2 when AI help looks banned
  -h, --help         show this help
  -v, --version      show the version

Set GITHUB_TOKEN to raise GitHub's rate limit (60 requests an hour without it).`;

const BEGINNER_LABEL = /good[\s-]first[\s-]issue|beginner|first[\s-]timers?|starter/i;

const VERDICTS = {
  banned: ['red', 'AI help looks BANNED'],
  'allowed-with-limits': ['yellow', 'AI help looks allowed, with limits'],
  allowed: ['green', 'AI help looks allowed'],
  unclear: ['yellow', 'AI is mentioned, but no clear rule was found'],
  'no-policy': ['dim', 'No AI policy found'],
};

const KIND_MARK = {
  ban: ['red', '✗'],
  'beginner-ban': ['red', '✗'],
  limit: ['yellow', '!'],
  allow: ['green', '✓'],
  disclose: ['dim', '•'],
  understand: ['dim', '•'],
};
const NOTE_KINDS = new Set(['disclose', 'understand']);
const MAX_NOTES = 4;

export function parseArgs(argv) {
  const options = { json: false, failOnBan: false, help: false, version: false };
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') options.json = true;
    else if (arg === '--fail-on-ban') options.failOnBan = true;
    else if (arg === '-h' || arg === '--help') options.help = true;
    else if (arg === '-v' || arg === '--version') options.version = true;
    else if (arg === '--issue') options.issue = Number(argv[++i]);
    else if (arg.startsWith('--issue=')) options.issue = Number(arg.slice('--issue='.length));
    else rest.push(arg);
  }
  options.target = rest[0];
  return options;
}

function painter(enabled) {
  const codes = { red: 31, green: 32, yellow: 33, dim: 2, bold: 1 };
  return (color, text) => (enabled ? `\x1b[${codes[color]}m${text}\x1b[0m` : text);
}

function shorten(sentence, max = 160) {
  return sentence.length > max ? `${sentence.slice(0, max - 1)}…` : sentence;
}

function render(result, paint) {
  const lines = [];
  const [color, label] = VERDICTS[result.verdict];
  lines.push(`${paint('bold', result.repo)}  ${paint('dim', result.url)}`, '');
  lines.push(`Verdict: ${paint(color, paint('bold', label))}`);
  if (result.beginnerBan) lines.push(paint('red', '  ✗ AI is not allowed on "good first issue" / beginner issues'));
  if (result.limits) lines.push(paint('yellow', '  ! Some kinds of AI use are limited (see the ! lines below)'));
  if (result.disclosure) lines.push('  • Say in your PR that AI helped');
  if (result.mustUnderstand) lines.push('  • You must understand and be able to explain your change');
  if (result.hasAgentInstructions && (result.verdict === 'unclear' || result.verdict === 'no-policy')) {
    lines.push('  • It has instructions for AI coding tools (like AGENTS.md), so AI tools are expected,');
    lines.push('    but no written rule for contributors was found. Ask in the issue before opening a PR.');
  }

  if (result.issue) {
    const { number, title, labels } = result.issue;
    const beginner = labels.some((l) => BEGINNER_LABEL.test(l));
    lines.push('', `Issue #${number}: ${title}`);
    lines.push(`  labels: ${labels.length ? labels.join(', ') : '(none)'}`);
    if (beginner && (result.beginnerBan || result.verdict === 'banned')) {
      lines.push(paint('red', '  ✗ This is a beginner issue and this project bans AI on it. Fix it by hand or pick another issue.'));
    } else if (beginner) {
      lines.push(paint('yellow', '  ! This is a beginner issue. Many projects want these done by hand, so ask first.'));
    }
  }

  const notes = result.evidence.filter((e) => NOTE_KINDS.has(e.kind));
  const shownNotes = new Set(notes.slice(0, MAX_NOTES));
  const shown = result.evidence.filter((e) => !NOTE_KINDS.has(e.kind) || shownNotes.has(e));
  if (shown.length) {
    lines.push('', 'Why:');
    let lastFile;
    for (const e of shown) {
      if (e.file !== lastFile) lines.push(`  ${paint('dim', e.file)}`);
      lastFile = e.file;
      const [markColor, mark] = KIND_MARK[e.kind];
      lines.push(`    ${paint(markColor, mark)} "${shorten(e.sentence)}"`);
    }
    const hidden = notes.length - shownNotes.size;
    if (hidden > 0) lines.push(paint('dim', `    (+${hidden} more notes, use --json to see all)`));
  }

  lines.push('', paint('dim', `Checked: ${result.checked.length ? result.checked.join(', ') : 'no contributing or AI policy files found'}`));
  lines.push(paint('dim', 'This is an automatic guess from keywords. Always read the policy yourself before opening a PR.'));
  return lines.join('\n');
}

export async function run(
  argv,
  { stdout = process.stdout, stderr = process.stderr, env = process.env, fetchImpl = globalThis.fetch } = {},
) {
  const options = parseArgs(argv);
  if (options.version) {
    stdout.write(`${version}\n`);
    return 0;
  }
  if (options.help || !options.target) {
    stdout.write(`${HELP}\n`);
    return options.help ? 0 : 1;
  }

  const target = parseTarget(options.target);
  if (!target) {
    stderr.write(`Could not read "${options.target}". Use owner/repo or a GitHub link.\n`);
    return 1;
  }
  const issueNumber = options.issue ?? target.issue;
  if (issueNumber !== undefined && !Number.isInteger(issueNumber)) {
    stderr.write('--issue needs a number, for example --issue 123\n');
    return 1;
  }

  const client = createClient({ token: env.GITHUB_TOKEN || env.GH_TOKEN, fetchImpl });
  try {
    const { fullName, url, files } = await client.collectPolicyFiles(target.owner, target.repo);
    const result = {
      repo: fullName,
      url,
      ...analyze(files),
      hasAgentInstructions: files.some((f) => isAIFile(f.path) && !/AI[_-]?POLICY/i.test(f.path)),
      checked: files.map((f) => f.label),
    };
    if (issueNumber !== undefined) result.issue = await client.getIssue(target.owner, target.repo, issueNumber);

    if (options.json) stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    else stdout.write(`${render(result, painter(stdout.isTTY && !env.NO_COLOR))}\n`);

    return options.failOnBan && result.verdict === 'banned' ? 2 : 0;
  } catch (error) {
    if (error instanceof GitHubError) {
      stderr.write(`${error.message}\n`);
      return 1;
    }
    throw error;
  }
}

