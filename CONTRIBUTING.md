# Contributing to SafeTrip

How to propose a change to SafeTrip.

## Getting started
1. Fork the repo and clone your fork.
2. Follow the **Local development** section of the [README](README.md).
3. Create a branch: `git checkout -b feat/short-description`.

## Branch & commit style
- Branches: `feat/...`, `fix/...`, `docs/...`, `chore/...`
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/):
  `feat: add expense editing`, `fix: correct split rounding`, `docs: update API table`.

## Before opening a pull request
- `cd backend && npm run check` passes (add tests for new behaviour).
- `cd frontend && npm run build` succeeds.
- No secrets, `.env` files or uploaded documents in the diff.
- Update `docs/API.md` if you changed an endpoint.

## Code guidelines
- Validate every request body with `zod`; never trust client input.
- Money is always integer minor units in the DB (see `toMinor` / `fromMinor`).
- Trip-scoped routes must go through `requireTripMember`.
- Keep route handlers thin; put reusable logic in `src/services/`.

## Reporting bugs
Open an issue with steps to reproduce, expected vs actual behaviour, and your OS/Node version.
