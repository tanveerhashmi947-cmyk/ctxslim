# Contributing to ctxslim

## Five-minute local setup

Install Node.js 20 or newer (CI checks 20.x and 22.x), then run:

```sh
git clone https://github.com/tanveerhashmi947-cmyk/ctxslim.git
cd ctxslim
npm install
npm run lint
npm test
```

If you do not have write access, clone your fork instead. The test script builds the project before running the tests.

## Branches

Start from an up-to-date `main`. Use a lowercase prefix and a short kebab-case description: `feat/<description>`, `fix/<description>`, `docs/<description>`, or `chore/<description>`. Example: `git switch -c docs/plugin-example`.

## Pull request checklist

- [ ] Target `main` and describe the change, the reason, and how you verified it.
- [ ] Use Conventional Commits for the PR title and commits: `type(scope): summary` (scope is optional), e.g. `docs: document custom pruners` or `fix(cli): validate token budget`.
- [ ] Run `npm run lint` and `npm test`; add or update tests for behavior changes.
- [ ] Update the README for changes to CLI flags or plugin usage.
- [ ] Exclude credentials, logs, and generated build output.
