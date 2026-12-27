# Changelog

All notable changes of `@ignitify/sdk`. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [semantic versioning](https://semver.org).

## [Unreleased]

## [0.2.0] - 2026-12-27

### Added

- `run.concurrency.limit` of `task.yaml` is in the types and in the deploy checks. Version 0.1 refuses a file with this key.
- `run_concurrency_limit` in a deployment.
- `waitForSlotMs` also waits while the task has reached its own limit (`task-concurrency-limit`).
- The reason `delivery-id-reused`: a webhook call that uses the delivery id of another body gets 422.

## [0.1.1] - 2026-12-27

### Changed

- A new README, with a table of what you can do and the guide for each. The code is the same as in 0.1.0.

## [0.1.0] - 2026-12-27

The first version.

### Added

- `Ignitify`: one client for the whole tenant API, with `whoami`. Server only, Node.js 22.13 or newer, no run-time dependencies.
- `runs`: start, start and wait, schedule, list, cancel and delete runs; read or follow their output and timeline; `endCause` tells why a run ended.
- `task<typeof import(...)>(slug)`: payload and result types from the task's own code.
- `schedules`, `hooks`, `secrets`, `tasks`, `deployments`, `vms`, `usage`, `notifications`, `users`, `groups` and `keys`.
- `signWebhook` and `verifyCallback`: sign a webhook call, and check a callback from Ignitify.
- `@ignitify/sdk/deploy`: `deploy` and `startDeploy` upload a task folder from a CI job, with no CLI. `onWarning` gets each warning before anything is sent.
- Safe repeats: a request is repeated only when that does no harm, `Retry-After` is obeyed, and a repeat with the same idempotency key within 24 hours gives the first run again.
- Error classes with the `reason` of the API, `mayHaveApplied`, and the `id` of the run or deployment that a wait was on. No error holds a key or a payload. An answer that is not from the API is a `ConnectionError`.
- A name for every type that a call takes or gives. Optional parameters accept `undefined`, also with `exactOptionalPropertyTypes`.
- `on_finish`, `schedules` and `webhook` of `task.yaml` are in the types and in the deploy errors.
