# Examples

Each file shows one feature. They are type-checked against the source, and the tests run them with no network.

| File                                                   | Shows                                                                             |
| :----------------------------------------------------- | :-------------------------------------------------------------------------------- |
| [01-client-setup.ts](01-client-setup.ts)               | Make the client, check the key                                                    |
| [02-run-and-wait.ts](02-run-and-wait.ts)               | Start a run and wait for its result                                               |
| [03-start-only.ts](03-start-only.ts)                   | Start a run and answer the user at once                                           |
| [04-typed-task.ts](04-typed-task.ts)                   | Payload and result types from the [task's code](tasks/nightly-aggregate/index.ts) |
| [05-idempotent-start.ts](05-idempotent-start.ts)       | One run for one event                                                             |
| [06-wait-timeout-cancel.ts](06-wait-timeout-cancel.ts) | Stop a wait, cancel a run, delete its record                                      |
| [07-errors.ts](07-errors.ts)                           | Handle every error in one place                                                   |
| [08-logs.ts](08-logs.ts)                               | Read or follow the output                                                         |
| [09-timeline.ts](09-timeline.ts)                       | The life of a run, and why it ended                                               |
| [10-progress.ts](10-progress.ts)                       | Show the progress of a run                                                        |
| [20-tasks.ts](20-tasks.ts)                             | Create, list and delete tasks                                                     |
| [26-flow-fan-out.ts](26-flow-fan-out.ts)               | One run for each item, a few at a time                                            |
