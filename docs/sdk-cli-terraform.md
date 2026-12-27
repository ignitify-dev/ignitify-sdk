# SDK, CLI or Terraform

All three use the same API and the same keys, and they work together. Choose by who acts.

| Who acts                                            | Use           | Why                                                       |
| :-------------------------------------------------- | :------------ | :-------------------------------------------------------- |
| Your application, while it serves its users         | **SDK**       | Typed calls, safe repeats and waits, inside your own code |
| A person at a terminal                              | **CLI**       | Try a task, read output, look at a failure, sign in       |
| A team that keeps the set-up of a workspace as code | **Terraform** | A plan to review before each change                       |
| A CI job that deploys a task                        | SDK or CLI    | [See below](#deploy-from-ci-sdk-or-cli)                   |

## By job

| Job                                         | SDK                          | CLI                     | Terraform                 |
| :------------------------------------------ | :--------------------------- | :---------------------- | :------------------------ |
| Start a run and use its result              | **Best**: `runs.start`       | To try it: `task:run`   | No                        |
| A schedule for each customer                | **Best**: `schedules.create` | By hand                 | No: customers come and go |
| A schedule that is the same for all         | In `task.yaml`               | In `task.yaml`          | `ignitify_schedule`       |
| Verify a callback                           | **Best**: `verifyCallback`   | No                      | No                        |
| Deploy a task from CI                       | `deploy`                     | `task:deploy`           | `ignitify_deployment`     |
| Make the first files of a new task          | No                           | **Best**: `task:create` | No                        |
| Users, groups and keys                      | From an admin tool           | By hand                 | **Best**: with a plan     |
| The sign-in of the owner, and the first key | No                           | **Only here**: `login`  | No                        |

## Deploy from CI: SDK or CLI

- **The SDK,** when the pipeline already runs Node.js, or when the script must act on the answer: fail when the code is not live, or start a run after the deploy.
- **The CLI,** when one command in a shell step is enough.

The SDK does not call the CLI, and you do not need to install it for a deploy.

## One owner for each thing

Do not let two tools own the same thing.

- **`task.yaml` is the only definition of a task:** also of its schedules, its callback and its webhook. The SDK has no second way to declare them in code. These three keys are new: see [the note](deploying-from-ci.md#schedules-callback-and-webhook).
- **What belongs to one customer** is made by your application with the SDK, and its id is in your database.
- **A schedule from `task.yaml`** cannot be edited with a call: you get `managed-by-task-yaml`. Change the file and deploy. You can pause it.
- **Secret values** are in no file. Store them with `secrets.set` or `secret:set`.

More: [CLI reference](https://ignitify.dev/docs/cli) · [Terraform](https://ignitify.dev/docs/guides/terraform)
