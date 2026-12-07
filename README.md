# ai-policy-check

Before you spend time on a pull request, check two things:

1. **Does this project allow AI-assisted contributions?** Some projects welcome AI help, some ask you to say that you used it, and some ban it, sometimes only on `good first issue` issues.
2. **Is the issue still free?** Or has someone already been assigned, opened a pull request, or said they would fix it?

The rules are spread across files like `CONTRIBUTING.md`, `AGENTS.md` and `AI_POLICY.md`, and offers to fix an issue are buried in its comments. `ai-policy-check` reads all of that for you and shows the exact sentences it based its answer on.

## How to use it

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing else to install.

1. On GitHub, open the project or the issue you want to work on.
2. Copy the link from your browser's address bar.
3. Open a terminal (PowerShell, Terminal, or the terminal in your code editor), type `npx ai-policy-check`, a space, and paste the link:

```sh
npx ai-policy-check <paste the link here>
```

- A **project** link looks like `https://github.com/OWNER/REPO`. You get the project's AI rules.
- An **issue** link looks like `https://github.com/OWNER/REPO/issues/123`. You also find out whether that issue is free.

The first time, npx asks `Ok to proceed? (y)`. Type `y` and press Enter.

You can also type the short name instead of the link: `npx ai-policy-check OWNER/REPO`, or `npx ai-policy-check OWNER/REPO --issue 123` for an issue.

> **Windows PowerShell:** if you see *"running scripts is disabled on this system"*, type `npx.cmd` instead of `npx`.

## Example

This is what you might see for an issue in a project called `example-org/notes-app`:

```text
example-org/notes-app  https://github.com/example-org/notes-app

Verdict: AI help looks allowed, with limits
  ! Some kinds of AI use are limited (see the ! lines below)
  • Say in your PR that AI helped

Issue #123: Export to PDF drops images
  labels: bug

  Is it free? ! Someone offered to work on it
    ! @sam offered 3 days ago: "I'd like to work on this."
    Ask them in the issue whether they still plan to work on it, before you start.

Why:
  CONTRIBUTING.md
    ✓ "AI tools are welcome as long as you review the result."
    ! "Large AI-generated changes without human review are not accepted."
    • "Mention in your pull request if AI helped."
```

## What the answers mean

**Verdict** (the project's AI rules):

| Verdict | Meaning |
| --- | --- |
| **BANNED** | The rules say not to send AI-generated contributions. |
| **allowed, with limits** | AI help is allowed, but some uses are not (for example on beginner issues, or large unreviewed changes). |
| **allowed** | The rules say AI help is fine. |
| **unclear** | AI is mentioned, but no clear rule was found. Ask the maintainers. |
| **no policy** | No AI rules were found. Ask the maintainers if you are unsure. |

It also tells you when a project asks you to **say in your PR that AI helped**, and when it says you must **understand and be able to explain** your change.

**Is it free?** (only when you give an issue):

| Answer | Meaning |
| --- | --- |
| **✓ Looks free** | No one is assigned, no open pull request mentions it, and no one has offered to fix it. Still leave a comment before you start, so others know. |
| **! Someone offered to work on it** | Someone wrote something like "I'd like to work on this" or "Happy to open a PR". Ask them first. If the offer is old and there is no pull request, the issue may be free. |
| **✗ Someone is already on it** | Someone is assigned, or there is an open pull request for it. Pick another issue. |
| **✗ This issue is closed** | Pick another issue. |

## Options

| Option | What it does |
| --- | --- |
| `--issue <n>` | Also check an issue: its labels, and whether someone is already working on it. |
| `--json` | Print the full result as JSON. |
| `--fail-on-ban` | Exit with code 2 when AI looks banned (handy in scripts). |
| `-h`, `--help` | Show help. |
| `-v`, `--version` | Show the version. |

## GitHub rate limit

Without a token, GitHub allows 60 requests an hour. One check uses about 5 requests, or about 8 when you also check an issue. To raise the limit, set `GITHUB_TOKEN`. If you use the GitHub CLI:

```powershell
$env:GITHUB_TOKEN = gh auth token   # PowerShell
```

```sh
export GITHUB_TOKEN=$(gh auth token)   # bash / zsh
```

The token is only sent to `api.github.com`.

## Files it reads

- In the repository: `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `AI_POLICY.md`, and the same names under `.github/` and `docs/`, plus `.github/copilot-instructions.md` and the pull request template.
- In the organization's `.github` repository: `AI_POLICY.md`, and `CONTRIBUTING.md` when the repository has none.
- For an issue: its labels, its text, its comments, and the pull requests in the same repository that mention it.

## Limits

This is an automatic guess based on keywords and sentence patterns, not a lawyer. It can miss rules written in unusual words, rules on a website, or rules in other languages. It can also miss offers to fix an issue that are worded unusually, or that were made somewhere else, like a chat server. **Always read the policy yourself before opening a PR.** If it gets a project wrong, please open an issue with the repository name.

## License

MIT
