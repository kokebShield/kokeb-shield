# Contributing Guide

## Branching & Commits

- Branch naming: `feat/<owner>-<topic>` (for example `feat/jemmy-services-api`, `fix/elsa-quick-exit`).
- Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `refactor:`).
- **Pull requests only:** Direct pushes to `main` are not allowed. Every change must go through a pull request.

## Reviewer Pairs

| Author | Primary Reviewer | Backup Reviewer |
| ------ | ---------------- | --------------- |
| Jemmy  | Elsa             | Sosena          |
| Elsa   | Jemmy            | Jemmy           |
| Sosena | Sosi             | Jemmy           |
| Sosi   | Sosena           | Sosena          |

## Contracts First & Ownership

- **Contracts first:** Any change to `packages/shared` (schemas, enums, constants, API contracts) must be proposed via PR and announced to the entire team before dependent work begins.
- **Ownership rule:** Each directory has a primary owner (see `.github/CODEOWNERS`). If you need a change in someone else's area, open a PR targeting their review rather than editing unilaterally.
