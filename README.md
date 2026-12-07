# can-i-contribute

Before you spend time on a pull request, check three things:

1. **Does this project allow AI-assisted contributions?** Some projects welcome AI help, some ask you to say that you used it, and some ban it, sometimes only on `good first issue` issues.
2. **Is the issue still free?** Or has someone already been assigned, opened a pull request, or said they would fix it?
3. **What else does the project expect?** For example: sign a CLA, sign off your commits, open the PR against a different branch, use a commit message style, or discuss the change first.

These rules are spread across files like `CONTRIBUTING.md`, `AI_POLICY.md` and the pull request template, and offers to fix an issue are buried in its comments. `can-i-contribute` reads all of that for you and shows the exact sentences it based its answer on.

> This package used to be called `ai-policy-check`. The old command name still works.

## How to use it

You need [Node.js](https://nodejs.org) 18 or newer. There is nothing else to install.

1. On GitHub, open the project or the issue you want to work on.
2. Copy the link from your browser's address bar.
3. Open a terminal (PowerShell, Terminal, or the terminal in your code editor), type `npx can-i-contribute`, a space, and paste the link:

```sh
npx can-i-contribute <paste the link here>
```

- A **project** link looks like `https://github.com/OWNER/REPO`. You get the project's AI rules and its checklist.
- An **issue** link looks like `https://github.com/OWNER/REPO/issues/123`. You also find out whether that issue is free.

The first time, npx asks `Ok to proceed? (y)`. Type `y` and press Enter.

You can also type the short name instead of the link: `npx can-i-contribute OWNER/REPO`, or `npx can-i-contribute OWNER/REPO --issue 123` for an issue.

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

Before you open a PR:
  [ ] Sign off every commit: use `git commit -s`, which adds a "Signed-off-by" line.
      CONTRIBUTING.md: "Please sign off your commits with git commit -s."
  [ ] Open your PR against the `develop` branch, not `main`.
      CONTRIBUTING.md: "Please open pull requests against the develop branch."
  [ ] Use the commit message style the project asks for, usually like `fix: short description`.
      CONTRIBUTING.md: "Commit messages must follow Conventional Commits."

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

**Before you open a PR** (the project's other rules, as a checklist):

| Item | Found from |
| --- | --- |
| Sign the CLA (Contributor License Agreement) | The contributing files, or a CLA bot or file in the project |
| Sign off every commit (`git commit -s`) | Mentions of "Signed-off-by" or the DCO, or a DCO bot |
| Open your PR against another branch | A sentence like "open pull requests against the `dev` branch", when that is not the project's main branch |
| Use the commit message style | Mentions of Conventional Commits or a commit message format |
| Discuss first | Sentences like "open an issue first" or "before working on a significant change" |
| Write in your own words | Projects that want issue and PR text written by you |
| Link the issue | Sentences like "link the issue in your PR with `Fixes #123`" |
| Add a changelog entry | Rules about changelog entries or changesets, or a `.changeset` folder |
| Test your change | Rules about adding tests or describing how you tested |
| Fill in the PR template | A pull request template in the project |

`AGENTS.md` and `CLAUDE.md` are not used for the checklist, because they are written for AI tools and often contain steps only maintainers need.

## Options

| Option | What it does |
| --- | --- |
| `--issue <n>` | Also check an issue: its labels, and whether someone is already working on it. |
| `--json` | Print the full result as JSON. |
| `--fail-on-ban` | Exit with code 2 when AI looks banned (handy in scripts). |
| `-h`, `--help` | Show help. |
| `-v`, `--version` | Show the version. |

## GitHub rate limit

Without a token, GitHub allows 60 requests an hour. One check uses about 6 requests, or about 9 when you also check an issue. To raise the limit, set `GITHUB_TOKEN`. If you use the GitHub CLI:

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
- The names (not the contents) of the files at the top of the repository and in `.github/workflows`, to spot CLA and DCO bots, `CLA.md`, `DCO` and `.changeset`.
- For an issue: its labels, its text, its comments, and the pull requests in the same repository that mention it.

## Limits

This is an automatic guess based on keywords and sentence patterns, not a lawyer. It can miss rules written in unusual words, rules on a website, or rules in other languages. It can also miss offers to fix an issue that are worded unusually, or that were made somewhere else, like a chat server, and checklist rules that live only in a project's website or wiki. **Always read the policy yourself before opening a PR.** If it gets a project wrong, please open an issue with the repository name.

## License

MIT
