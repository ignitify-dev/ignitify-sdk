# Examples

Each file shows one feature. They are type-checked against the source, and the tests run them with no network.

| File                                                       | Shows                                                                                                      |
| :--------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------- |
| [01-client-setup.ts](01-client-setup.ts)                   | Make the client, check the key                                                                             |
| [02-run-and-wait.ts](02-run-and-wait.ts)                   | Start a run and wait for its result                                                                        |
| [03-start-only.ts](03-start-only.ts)                       | Start a run and answer the user at once                                                                    |
| [04-typed-task.ts](04-typed-task.ts)                       | Payload and result types from the [task's code](tasks/nightly-aggregate/index.ts)                          |
| [05-idempotent-start.ts](05-idempotent-start.ts)           | One run for one event                                                                                      |
| [06-wait-timeout-cancel.ts](06-wait-timeout-cancel.ts)     | Stop a wait, cancel a run, delete its record                                                               |
| [07-errors.ts](07-errors.ts)                               | Handle every error in one place                                                                            |
| [08-logs.ts](08-logs.ts)                                   | Read or follow the output                                                                                  |
| [09-timeline.ts](09-timeline.ts)                           | The life of a run, and why it ended                                                                        |
| [10-progress.ts](10-progress.ts)                           | Show the progress of a run                                                                                 |
| [11-one-time-schedule.ts](11-one-time-schedule.ts)         | One run at a later time, and its cancel                                                                    |
| [12-recurring-schedules.ts](12-recurring-schedules.ts)     | A schedule for each customer                                                                               |
| [13-webhook-create.ts](13-webhook-create.ts)               | Let another system start runs with no key                                                                  |
| [14-webhook-send.ts](14-webhook-send.ts)                   | Send a signed webhook                                                                                      |
| [15-callback-receive.ts](15-callback-receive.ts)           | Verify a callback and do its work once                                                                     |
| [16-secrets.ts](16-secrets.ts)                             | Store the secrets of a task                                                                                |
| [17-deploy-from-ci.ts](17-deploy-from-ci.ts)               | Deploy a task folder from a CI job, and see if it is live                                                  |
| [18-deploy-task-yaml-keys.ts](18-deploy-task-yaml-keys.ts) | One deploy sets the schedules, the callback and the webhook of a [task](tasks/nightly-aggregate/task.yaml) |
| [19-deployments.ts](19-deployments.ts)                     | Read builds, go back to the deployment before, advice on packages                                          |
| [20-tasks.ts](20-tasks.ts)                                 | Create, list and delete tasks                                                                              |
| [21-vms.ts](21-vms.ts)                                     | List the VMs and stop one                                                                                  |
| [22-usage-and-quota.ts](22-usage-and-quota.ts)             | What the plan allows, and what was used                                                                    |
| [23-notifications.ts](23-notifications.ts)                 | Send the open alerts to your chat                                                                          |
| [24-users-groups-keys.ts](24-users-groups-keys.ts)         | A key for one application, its rotation and its end (owner key)                                            |
| [25-testing.ts](25-testing.ts)                             | Test your code with no network                                                                             |
| [26-flow-fan-out.ts](26-flow-fan-out.ts)                   | One run for each item, a few at a time                                                                     |
| [27-flow-chain.ts](27-flow-chain.ts)                       | The callback of one run starts the next                                                                    |
| [28-debounce-and-throttle.ts](28-debounce-and-throttle.ts) | Many events, few runs                                                                                      |
| [29-same-question-once.ts](29-same-question-once.ts)       | One run and one answer for many callers                                                                    |
| [30-when-there-is-room.ts](30-when-there-is-room.ts)       | Start when a slot is free                                                                                  |
| [31-fallback.ts](31-fallback.ts)                           | The last good result, and a stop for a schedule that fails                                                 |
