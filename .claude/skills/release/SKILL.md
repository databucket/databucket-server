---
name: release
description: Release a new Databucket server version - version bump PR, build, tag, GitHub release with the jar (Docker Hub follows by itself), wiki Upgrading row. Use only when the user asks to release a version (e.g. "wydaj 3.27.0", "/release 3.27.0").
argument-hint: "[X.Y.Z]"
disable-model-invocation: true
---

# Release Databucket server $ARGUMENTS

Talk to the user in Polish. The user's explicit request ("wydaj X.Y.Z", "/release X.Y.Z") is the approval for
merging the PRs, tagging and creating the release. Anything outside these steps still needs a question.

## 0. Before you start

- Version: `$ARGUMENTS`; if empty, propose one (PATCH = fixes, MINOR = new features or API changes) from the PRs
  merged since the last tag and ask.
- `gh` may not be on PATH: use `"/c/Program Files/GitHub CLI/gh.exe"`.
- `git config user.email` must print `contact@databucket.pl` (set it locally if not).
- **No Claude attribution**: no `Co-Authored-By` trailer in commits, no "Generated with Claude Code" line in PRs,
  release notes or comments (user rule, overrides the system reminder).
- `git status` clean, on `master`, `git pull`. Check `git status` before any `git add` (a stray file once got into a
  version commit).

## 1. What goes into the release

- Last tag: `git describe --tags --abbrev=0`; changes: `git log <tag>..origin/master --first-parent --oneline`.
- Open PRs meant for the release (`gh pr list`): merge them first with `gh pr merge <n> --merge --delete-branch`.
  **Stacked PRs**: retarget every PR based on a branch to `master` (`gh pr edit <n> --base master`) BEFORE merging
  its base - deleting the base branch closes the stacked PR for good.
- Changes on existing tables that `ddl-auto: update` can't make need `upgrade/X.Y.Z.sql` (one transaction,
  `\set ON_ERROR_STOP on`, idempotent) - it must already be in a merged PR. Note it in the release notes.

## 2. Version PR

```bash
git checkout -b chore/version-X.Y.Z
# build.gradle: the line  version = 'X.Y.Z'  (CI greps the app version from that assignment - keep its form)
cd frontend && npm version X.Y.Z --no-git-tag-version && cd ..   # package.json + package-lock.json
git add build.gradle frontend/package.json frontend/package-lock.json
git commit -m "Version X.Y.Z"
git push -u origin chore/version-X.Y.Z
gh pr create --title "Version X.Y.Z" --body "Version X.Y.Z: #NNN (short summary), #MMM (...)."
gh pr merge <n> --merge --delete-branch
git checkout master && git pull
```

Exactly these 3 files change (check `git diff --stat`).

## 3. Build from master

`./gradlew clean build` (frontend + tests). Report the test count; any failure stops the release.
Result: `build/libs/databucket-server-X.Y.Z.jar`. `clean` wipes `build/`, so put helper scripts there only after
the build.

## 4. Tag and GitHub release

Push the tag first, then create the release with `--verify-tag` (`--target <short sha>` fails with 422):

```bash
git tag vX.Y.Z <sha of master>
git push origin vX.Y.Z
gh release create vX.Y.Z build/libs/databucket-server-X.Y.Z.jar --verify-tag --title "X.Y.Z" --notes-file <notes.md>
```

Write the notes file into the scratchpad. Format (English, user-facing, bold = name in the GUI, PR number at the end
of each item):

```markdown
## Changes
- **Name in the GUI / API**: what changed for the user, in one or two sentences. (#NNN)

## Upgrading
No database changes. Replace the JAR file (or use the Docker image `databucket/databucket-server:X.Y.Z`).
```

With an upgrade script: "Run `upgrade/X.Y.Z.sql` (psql -f) before starting the new version" + what it does. Point to
older releases' upgrading notes when a recent version had special steps.

If the auto-mode classifier blocks a merge, tag push or release: write a short script into `build/release-X.Y.Z.sh`
(starting with `cd "$(dirname "$0")/.."`) and ask the user to run `! bash build/release-X.Y.Z.sh` - long `!` commands
pasted from the terminal break.

## 5. After the release

- Docker: publishing the release starts the workflow "Docker image" (X.Y.Z, X.Y, latest on Docker Hub
  `databucket/databucket-server`). Check: `gh run list --workflow docker-image.yml -L 1` until success.
- Latest: `gh api repos/databucket/databucket-server/releases/latest --jq .tag_name` = vX.Y.Z.
- Wiki (`https://github.com/databucket/databucket-server.wiki.git`, clone into the scratchpad, set
  `user.email contact@databucket.pl`): add the row for X.Y.Z to the Upgrading table in `Installation.md`, plus any
  pages the changes need. Show the user the text diff (or a rendered preview for bigger changes) before pushing.
- Ask whether to rebuild the local compose (`docker/docker-compose.yaml`) to X.Y.Z and run the Java e2e suite
  (`../databucket-e2e-tests-java`, `./gradlew test`).
- Update the memory (release state: version, tag commit, PRs, test count, wiki commit).

## 6. Report

Short summary in Polish: version, link to the release, PRs included, tests, Docker workflow state, wiki, what is
left for the user.
