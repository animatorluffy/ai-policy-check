# ai-policy-check

Check whether an open source project allows AI-assisted contributions **before** you spend time on a pull request.

More and more projects have rules about AI: some welcome it, some ask you to disclose it, some ban it, and some ban it only on `good first issue` issues (and close those PRs automatically). The rules live in different files — `CONTRIBUTING.md`, `AGENTS.md`, `AI_POLICY.md`, or the organization's `.github` repository — so they are easy to miss.

`ai-policy-check` reads those files for you and gives a quick verdict, with the exact sentences it based it on.

## Usage

No install needed (Node.js 18 or newer):

```sh
npx ai-policy-check immich-app/immich
```

Check a specific issue too — beginner issues often have stricter rules:

```sh
npx ai-policy-check https://github.com/immich-app/immich/issues/33847
npx ai-policy-check temporalio/sdk-typescript --issue 1656
```

Example output:

```text
immich-app/immich  https://github.com/immich-app/immich

Verdict: AI help looks BANNED
  ✗ AI is not allowed on "good first issue" / beginner issues
  • You must understand and be able to explain your change

Issue #33847: External domain setting rejects plain domains
  labels: good first issue, 🗄️server
  ✗ This is a beginner issue and this project bans AI on it. Fix it by hand or pick another issue.

Why:
  CONTRIBUTING.md
    ✗ "We ask you not to open PRs generated with an LLM."
    ✗ "LLMs must not be used to fix GitHub issues labelled good first issue."
    ...
```

## Verdicts

| Verdict | Meaning |
| --- | --- |
| **BANNED** | The rules say not to send AI-generated contributions. |
| **allowed, with limits** | AI help is allowed, but some uses are not (for example beginner issues, or large unreviewed changes). |
| **allowed** | The rules say AI help is fine. |
| **unclear** | AI is mentioned, but no clear rule was found. Ask the maintainers. |
| **no policy** | No AI rules were found. Ask the maintainers if you are unsure. |

It also tells you when a project asks you to **disclose** AI use in your PR, and when it says you must **understand and explain** your change.

## Options

| Option | What it does |
| --- | --- |
| `--issue <n>` | Also check an issue's labels. |
| `--json` | Print the full result as JSON. |
| `--fail-on-ban` | Exit with code 2 when AI looks banned (handy in scripts). |
| `-h`, `--help` | Show help. |
| `-v`, `--version` | Show the version. |

## GitHub rate limit

Without a token, GitHub allows 60 requests an hour, and one check uses about 5. To raise the limit, set `GITHUB_TOKEN`. If you use the GitHub CLI:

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

## Limits

This is an automatic guess based on keywords and sentence patterns, not a lawyer. It can miss rules written in unusual words, rules on a website, or rules in other languages. **Always read the policy yourself before opening a PR.** If it gets a project wrong, please open an issue with the repository name.

## License

MIT
