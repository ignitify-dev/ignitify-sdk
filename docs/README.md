# Documentation of the Ignitify SDK

> [!IMPORTANT]
> **In development.** The package is not on npm yet. These pages describe the planned first version, `0.1.0`. Names can still change.

## Start here

1. [Getting started](getting-started.md): from nothing to the first completed run.
2. [Runs and waiting](runs-and-waiting.md): start, wait, output, cancel, lists.
3. [Idempotency and retries](idempotency-and-retries.md): what happens when a call fails half-way. Read it before you go live.
4. [Errors](errors.md): each error class, and what to do.

## Find a page

| Your question                                             | Page                                                  |
| :-------------------------------------------------------- | :---------------------------------------------------- |
| How do I get the first run?                               | [Getting started](getting-started.md)                 |
| What can I build with it?                                 | [Use cases](use-cases.md)                             |
| Do I need the SDK, the CLI or Terraform?                  | [SDK, CLI or Terraform](sdk-cli-terraform.md)         |
| How do I start a run and get its result?                  | [Runs and waiting](runs-and-waiting.md)               |
| How do I run a task later, or each week for one customer? | [Schedules](schedules.md)                             |
| How does my server learn that a run ended?                | [Webhooks and callbacks](webhooks-and-callbacks.md)   |
| How do I chain runs, or start many at once?               | [Flow control](flow-control.md)                       |
| Can my code run twice and start only one run?             | [Idempotency and retries](idempotency-and-retries.md) |
| What does this error mean?                                | [Errors](errors.md)                                   |
| How do I deploy a task from CI?                           | [Deploy from CI](deploying-from-ci.md)                |
| How do I test my code with no network?                    | [Test your code](testing.md)                          |
| Which parameters and permissions does this call have?     | [Reference](reference.md)                             |
| Where is code that I can copy?                            | [Examples](../examples/README.md)                     |

The task itself (its code, `task.yaml`, network, secrets, sizes and plans) is in the platform docs: [ignitify.dev/docs](https://ignitify.dev/docs).

## Words

| Word           | Meaning                                                                      |
| :------------- | :--------------------------------------------------------------------------- |
| **Workspace**  | Your account on Ignitify. A key belongs to one workspace                     |
| **Task**       | A name that you keep, the _slug_, for example `resize-image`                 |
| **Deployment** | One build of the task's code. A new run uses the newest one that is ready    |
| **Run**        | One execution of a deployment, in a MicroVM. It has a payload, then a result |
| **Callback**   | The request that Ignitify sends to your server when a run ended              |
| **Webhook**    | An address that starts a run when another system calls it, with no API key   |
