# Postman QA smoke tests

Run `pnpm test:qa-api` from the repository root after installing workspace dependencies. The command starts the Express API on a temporary loopback port with an in-memory PGlite database. It needs no Postman account, access tokens, or running development server.

A Node test runner (`apps/api/tests/postman-smoke.mjs`) executes one selected case from each of the eight phase collections in order directly via `fetch` and `node:vm`. Each case keeps its original request, inherited scripts, and response assertions. The output names each case by its QA log ID. A failed assertion, skipped request, or missing case makes the command exit with an error.

The smoke cases cover a missing login field, invalid public listing filters, and unauthenticated reads. The full collections also contain cases that require dedicated accounts, seeded records, or integrations. The smoke command leaves the phase CSV logs untouched.

The CI quality matrix runs the same command on pull requests, pushes to `main`, and manual CI runs. Include the eight `qa-negative-phase-*.json` files from this directory when committing the runner.
