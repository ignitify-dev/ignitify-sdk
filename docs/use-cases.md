# Use cases

Each one says why, the shape, what goes wrong most often, and where the code is.

**Is a task the right place?** Yes, when the work is slow, heavy, on a schedule, or done by code that you do not want inside your application. No, when a user waits for an answer in milliseconds: a run can need a new MicroVM first.

## Work after a request

A user signs up, imports a list or asks for an export. The work takes seconds or minutes, and the web request must not.

- **Shape:** `runs.start` with an idempotency key → answer the user → a [callback](webhooks-and-callbacks.md) → read the run → store the result.
- **Take care:** the callback can arrive before the answer of `start`. Put your own id in the payload, and find your row with it. A callback can also be lost: look at old unfinished rows.
- **Code:** a complete [web application](../examples/tutorials/background-job/app.ts) · [start only](../examples/03-start-only.ts) · [callback](../examples/15-callback-receive.ts)

## A report for each customer

Each customer gets a report on Monday morning, in their own time zone.

- **Shape:** `schedules.create` when the customer subscribes, with the customer id in the payload. `schedules.delete` when they leave. Nothing of yours must be awake at the time of the report.
- **Take care:** a schedule made here has no name. Store `schedule_id` with the customer. Do not create the schedules at each start of your application.
- **Code:** a complete [example](../examples/tutorials/customer-reports/reports.ts) · [recurring schedules](../examples/12-recurring-schedules.ts)

## Images and documents

Make thumbnails, read text from a PDF, convert a video.

- **Shape:** put the file into your own storage → start a run with its address → the task reads it, writes the output to your storage, and returns the new address.
- **Take care:** a payload and a result are small (`limits.max_payload_bytes` and `limits.max_result_bytes` of `whoami`): send an address, never the file. The task needs outbound network in `task.yaml`, and a plan that has it. A tool such as `ffmpeg` goes into `build.system_packages`.
- **Code:** [run and wait](../examples/02-run-and-wait.ts) · [many at once](../examples/26-flow-fan-out.ts) · [progress](../examples/10-progress.ts)

## Code that you did not write

A plugin of a customer, a formula, or code that a language model wrote. It must not see your servers, your keys or the data of another customer.

- **Shape:** one task that gets the code in its payload and runs it. With the default settings, a task has no network, and each run gets a new MicroVM that is removed after it.
- **Take care:** the code can use all that the task has. So declare no `secrets` in this task, and no network, or a short `egress_allow` list. Set `timeout_sec` and `deadline_sec`. The output comes from a stranger: show it as text, and never act on it.
- **Code:** the task is in the tutorial [code sandbox](https://ignitify.dev/tutorials/code-sandbox). Start it as in [run and wait](../examples/02-run-and-wait.ts).

## Deploy with your application

The task's code is in the repository of your application, and both must go live together.

- **Shape:** a CI job calls `deploy`, and fails when `serving` is `false`.
- **Take care:** for a moment, the new application can meet the old task, and the other way round. Change a payload in two steps: first the task accepts both shapes, then the application sends the new one. Give CI a key of its own.
- **Code:** [deploy from CI](../examples/17-deploy-from-ci.ts) · [a script](../examples/tutorials/customer-reports/deploy.ts) and [its workflow](../examples/tutorials/customer-reports/deploy.yml) · [guide](deploying-from-ci.md)

## Steps that follow each other

Fetch, then aggregate, then send.

- **Shape:** the callback of one run starts the next, with a key that names the run before. No process of yours waits, so a restart loses nothing.
- **Take care:** when the next start fails for longer than the repeats of the callback, the chain stops with no error. Keep a list of chains, and start the missing step from a timer.
- **Code:** [chain](../examples/27-flow-chain.ts) · [guide](flow-control.md)

## One result from many runs

Resize all images of an album, or check a list of sites, then make one summary.

- **Shape:** `startAndWait` for each item, a few at a time, with a key for each item. After a stop, call again with the same keys to go on.
- **Take care:** the limit of your plan refuses, it does not queue. Use `waitForSlotMs`, and leave room for the other runs of the workspace.
- **Code:** [fan-out](../examples/26-flow-fan-out.ts)

## A trigger from another system

Another system must start a run, and you do not want to give it a key.

- **Shape:** a webhook of the task. The sender signs each call with the secret of that webhook.
- **Take care:** the sender must sign in the way of Ignitify. For a service with a signature of its own, let your server receive the call and verify it, then use `runs.start`.
- **Code:** [create](../examples/13-webhook-create.ts) · [send](../examples/14-webhook-send.ts)

## An expensive answer, asked often

Ten people open the same dashboard, and the report behind it takes a minute.

- **Shape:** `startAndWait` with the question as the idempotency key: all of them get the one run.
- **Take care:** all that changes the answer goes into the key, for example the day and the team. Check the rights of each person before the call.
- **Code:** [the same question once](../examples/29-same-question-once.ts)
