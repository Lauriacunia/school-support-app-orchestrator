# AGENTS.md

## Language rules

- **Code and documentation: English.** All source code (identifiers, comments, commit messages, logs, error messages in code) and all documentation (README, specs, ADRs, etc.) must be written in English.
- **Application UI: European Portuguese (pt-PT).** The app being developed is a Portuguese (Portugal) product. All user-facing text — interface labels, buttons, messages, notifications, emails, etc. — must be in European Portuguese, not Brazilian Portuguese (e.g. "ecrã", not "tela"; "utilizador", not "usuário").

## Git rules

- **Agents never commit or push.** No agent may run `git commit` or `git push` (or anything that creates commits or updates a remote: `git merge`, `git rebase`, `git tag`, `git reset`, etc.). Agents leave their changes in the working tree; the user reviews them and commits.
- Read-only git commands (`git status`, `git diff`, `git log`) are allowed.
