# Contributing

Thank you for helping. Open an issue before a large change, so that we can agree on it first.

## Developer Certificate of Origin (DCO)

Sign off every commit. This states that you wrote the change or have the right to submit it under the project licence ([developercertificate.org](https://developercertificate.org)).

```sh
git commit -s -m "fix(runs): ..."
```

## Set up and check

You need Node.js 22.13 or newer.

```sh
npm ci
npm run check
```

`check` runs the types, the linter, the tests and the build. The tests use no network and no key.

## Pull requests

1. Keep one topic in one pull request.
2. Add or change the tests, the docs and the example of the feature in the same pull request.
3. Add a line under "Unreleased" in [CHANGELOG.md](CHANGELOG.md) when users can see the change.

## Code rules

- Decisions are pure functions. Network, files and the clock stay at the edge and are given as parameters.
- No run-time dependencies and no install scripts.
- A key, a secret or a payload never appears in an error, a log or a test snapshot.
- Do not edit files in `src/generated/`: they come from the Ignitify platform, and the next export replaces them. Open an issue instead.

## Never put in this repository

Credentials, customer data, or internal details of the Ignitify platform. This repository is public.
